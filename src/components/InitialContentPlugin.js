// InitialContentPlugin.js
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getRoot, $getSelection, $isParagraphNode, $isRangeSelection, $isTextNode } from 'lexical';
import { useEffect, useRef } from 'react';

import { $domToNodes, parseHtml } from '../utils/html-to-nodes';

/**
 * Seeds the editor with initial HTML content exactly once, on mount.
 *
 * The host application supplies trusted HTML (e.g. a saved draft or a
 * pre-filled template), so the content is converted faithfully via
 * `$domToNodes` without the strict paste sanitizer — preserving
 * images, tables, and code blocks. The seed runs a single time; later changes
 * to `html` are ignored so a user's edits are never clobbered by a re-render.
 *
 * @param {object} props
 * @param {string} [props.html] initial HTML content; falsy values are a no-op
 * @param {boolean} [props.keepFormatting] keep colour, alignment, indent and list start
 * @returns {null}
 */
export function InitialContentPlugin({ html, keepFormatting }) {
  const [editor] = useLexicalComposerContext();
  const seededRef = useRef(false);

  useEffect(() => {
    if (seededRef.current || !html) {
      return;
    }
    seededRef.current = true;

    // Outside the update: see parseHtml.
    const dom = parseHtml(html, keepFormatting);
    editor.update(
      () => {
        const root = $getRoot();
        // A value that arrives late must not replace what the user already wrote.
        const [first] = root.getChildren();
        if (
          root.getChildrenSize() > 1 ||
          (first && !($isParagraphNode(first) && first.isEmpty()))
        ) {
          return;
        }
        // Replace the default empty paragraph, then insert the parsed nodes at a
        // root selection so inline/text nodes are wrapped into blocks correctly.
        const nodes = $domToNodes(editor, dom);
        // Nothing to show, such as an empty list: keep the empty line.
        if (nodes.length === 0) return;
        root.clear();
        root.select();
        const selection = $getSelection();
        if ($isRangeSelection(selection)) {
          selection.insertNodes(nodes);
          // The caret is at the end now. Typing goes on in the format of the text
          // there, as it does after any other move.
          const last = selection.anchor.getNode();
          if ($isTextNode(last)) {
            selection.format = last.getFormat();
            selection.style = last.getStyle();
          }
        } else {
          root.append(...nodes);
        }
      },
      // Loading leaves the caret at the end. Keep it out of the page while the focus is
      // elsewhere: Firefox starts the next Tab there, past all that is before the editor.
      { tag: 'collaboration' },
    );
  }, [editor, html, keepFormatting]);

  // React's strict mode attaches the editor twice, which writes the caret again.
  useEffect(
    () =>
      editor.registerRootListener((root) => {
        const selection = window.getSelection();
        if (root && document.activeElement !== root && root.contains(selection.anchorNode)) {
          selection.removeAllRanges();
        }
      }),
    [editor],
  );

  return null;
}
