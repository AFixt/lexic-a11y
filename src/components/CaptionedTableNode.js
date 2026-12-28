// A table with a <caption>. Lexical has no caption support and every child of a
// TableNode must be a row, so the caption is kept on the node: the editor shows
// it as generated content (see Editor.css) and the export writes it back as the
// table's first child. It is preserved, not editable (#214).
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $createTableNode, TableNode, applyTableHandlers } from '@lexical/table';
import { $getNodeByKey, $nodesOfType } from 'lexical';
import { useEffect } from 'react';

import { sanitizePastedHtml } from '../utils/sanitize-html';

// textContent has nothing for a line break or a block edge, so each gets a space.
const textOf = (html) =>
  new DOMParser()
    .parseFromString(
      html.replaceAll(/<br>|<\/?(?:p|h\d|li|pre|blockquote)\b[^>]*>/g, ' $& '),
      'text/html',
    )
    .body.textContent.replaceAll(/\s+/g, ' ')
    .trim();

// The captions come off before Lexical walks the table's children. The content
// is the host's, so it is held to the same allow-list as pasted HTML.
function convertCaptionedTable(table) {
  const captions = table.querySelectorAll(':scope > caption');
  // The sanitizer drops images: keep the alt text, which may be all the caption says.
  for (const image of captions[0].querySelectorAll('img')) image.replaceWith(image.alt);
  const caption = sanitizePastedHtml(captions[0].innerHTML);
  for (const element of captions) element.remove();
  return { node: textOf(caption) ? new CaptionedTableNode(caption) : $createTableNode() };
}

export class CaptionedTableNode extends TableNode {
  static getType() {
    return 'captioned-table';
  }

  static clone(node) {
    return new CaptionedTableNode(node.__caption, node.__key);
  }

  static importDOM() {
    return {
      table: (table) =>
        table.querySelector(':scope > caption')
          ? { conversion: convertCaptionedTable, priority: 2 }
          : null,
    };
  }

  static importJSON({ caption }) {
    return new CaptionedTableNode(sanitizePastedHtml(caption));
  }

  constructor(caption, key) {
    super(key);
    this.__caption = caption;
  }

  exportJSON() {
    return { ...super.exportJSON(), type: 'captioned-table', caption: this.__caption };
  }

  createDOM(config, editor) {
    const table = super.createDOM(config, editor);
    const text = textOf(this.__caption);
    // No child element: Lexical reads every child of a <table> as rows of cells.
    table.dataset.lexicCaption = text;
    table.setAttribute('aria-label', text);
    return table;
  }

  exportDOM(editor) {
    const output = super.exportDOM(editor);
    return {
      ...output,
      after: (element) => {
        const table = output.after(element);
        table.removeAttribute('data-lexic-caption');
        table.removeAttribute('aria-label');
        const caption = table.ownerDocument.createElement('caption');
        caption.innerHTML = this.__caption;
        table.prepend(caption);
        return table;
      },
    };
  }
}

/**
 * Give captioned tables the cell selection, arrow and Tab handling that
 * TablePlugin attaches only to nodes of type TableNode itself.
 */
export function CaptionedTablePlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    const selections = new Map();
    const attach = (key) => {
      const node = $getNodeByKey(key);
      const element = editor.getElementByKey(key);
      if (node && element && !selections.has(key)) {
        selections.set(key, applyTableHandlers(node, element, editor, true));
      }
    };
    // The seed can be committed before this runs, as TablePlugin also allows for.
    editor.getEditorState().read(() => {
      for (const node of $nodesOfType(CaptionedTableNode)) attach(node.getKey());
    });
    const unregister = editor.registerMutationListener(CaptionedTableNode, (mutations) => {
      editor.getEditorState().read(() => {
        for (const [key, mutation] of mutations) {
          if (mutation === 'created') attach(key);
          if (mutation === 'destroyed') {
            selections.get(key)?.removeListeners();
            selections.delete(key);
          }
        }
      });
    });
    return () => {
      unregister();
      for (const selection of selections.values()) selection.removeListeners();
    };
  }, [editor]);

  return null;
}
