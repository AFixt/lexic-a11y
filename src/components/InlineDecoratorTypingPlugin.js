// InlineDecoratorTypingPlugin.js
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $createRangeSelection,
  $getNearestNodeFromDOMNode,
  $getSelection,
  $isDecoratorNode,
  $isNodeSelection,
  $setSelection,
  COMMAND_PRIORITY_CRITICAL,
  KEY_ARROW_LEFT_COMMAND,
  KEY_ARROW_RIGHT_COMMAND,
} from 'lexical';
import { useEffect, useRef } from 'react';

function isInlineDecorator(node) {
  return $isDecoratorNode(node) && node.isInline();
}

/**
 * Put a collapsed caret immediately before or after a node. Must run inside
 * an editor update.
 * @param {object} node the node to sit beside
 * @param {boolean} before place the caret before the node rather than after
 * @returns {object} the new range selection
 */
function $selectBeside(node, before) {
  const parent = node.getParentOrThrow();
  const offset = node.getIndexWithinParent() + (before ? 0 : 1);
  const range = $createRangeSelection();
  range.anchor.set(parent.getKey(), offset, 'element');
  range.focus.set(parent.getKey(), offset, 'element');
  $setSelection(range);
  return range;
}

/**
 * When the selection is a NodeSelection of inline decorators (an image chosen
 * by the arrow keys, or by the accessibility checker's "show issue"), turn it
 * into a caret beside them and insert the text there. Must run inside an
 * editor update.
 *
 * Lexical's NodeSelection ignores typed text, so without this the browser
 * inserts it natively wherever the DOM caret sits — the start of the
 * document — and Lexical adopts that (INV-474). The image itself is kept:
 * typing next to a selected inline image never deletes it.
 *
 * @param {string} text the text to insert
 * @param {boolean} before insert before the first selected node rather than
 *   after the last one
 * @returns {boolean} whether the text was inserted
 */
export function $insertTextBesideSelectedInline(text, before = false) {
  const selection = $getSelection();
  if (!$isNodeSelection(selection)) return false;
  const nodes = selection.getNodes();
  if (nodes.length === 0 || !nodes.every(isInlineDecorator)) return false;
  $selectBeside(before ? nodes[0] : nodes[nodes.length - 1], before).insertText(text);
  return true;
}

// Keeps typing next to an inline image (a DecoratorNode such as ImageNode):
// - A click on the image puts the caret on the side that was clicked. Lexical
//   has no click handling for it, so the caret used to stay where it was —
//   often the start of the document — and the next keystroke landed there.
// - Typing while the image is selected as a node lands beside it: before it
//   when the last move was ArrowLeft, otherwise after it.
export function InlineDecoratorTypingPlugin() {
  const [editor] = useLexicalComposerContext();
  const leftwardRef = useRef(false);

  useEffect(() => {
    const remember = (leftward) => () => {
      leftwardRef.current = leftward;
      return false;
    };
    const offLeft = editor.registerCommand(
      KEY_ARROW_LEFT_COMMAND,
      remember(true),
      COMMAND_PRIORITY_CRITICAL,
    );
    const offRight = editor.registerCommand(
      KEY_ARROW_RIGHT_COMMAND,
      remember(false),
      COMMAND_PRIORITY_CRITICAL,
    );

    const handleClick = (event) => {
      const root = editor.getRootElement();
      const target = event.target instanceof Element ? event.target : null;
      const host = target ? target.closest('[data-lexical-decorator]') : null;
      if (!root || !host || !root.contains(host)) return;
      const rect = host.getBoundingClientRect();
      const before = event.clientX < rect.left + rect.width / 2;
      leftwardRef.current = false;
      editor.update(
        () => {
          const node = $getNearestNodeFromDOMNode(host);
          if (node && isInlineDecorator(node)) $selectBeside(node, before);
        },
        { discrete: true },
      );
    };

    // Capture phase, so this runs before Lexical's own beforeinput handler,
    // which returns early on a NodeSelection and lets the browser insert.
    const handleBeforeInput = (event) => {
      if (event.inputType !== 'insertText' || typeof event.data !== 'string' || !event.data) {
        return;
      }
      let handled = false;
      editor.update(
        () => {
          handled = $insertTextBesideSelectedInline(event.data, leftwardRef.current);
        },
        { discrete: true },
      );
      if (handled) {
        // Lexical's own listener on the same root would otherwise insert the
        // text a second time, at the stale DOM caret.
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };

    const offRoot = editor.registerRootListener((rootElement, prevRootElement) => {
      if (prevRootElement) {
        prevRootElement.removeEventListener('beforeinput', handleBeforeInput, true);
        prevRootElement.removeEventListener('click', handleClick);
      }
      if (rootElement) {
        rootElement.addEventListener('beforeinput', handleBeforeInput, true);
        rootElement.addEventListener('click', handleClick);
      }
    });

    return () => {
      offLeft();
      offRight();
      offRoot();
    };
  }, [editor]);

  return null;
}
