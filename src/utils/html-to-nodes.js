// html-to-nodes.js
// Convert an HTML string into Lexical nodes for a given editor.
import { $generateNodesFromDOM } from '@lexical/html';

import { keepCodeLanguages } from './code-language';
import { markHostStyles } from './mark-host-styles';

/**
 * Parse an HTML string and prepare the document for Lexical's importer.
 *
 * Call it outside `editor.update()`: WebKit runs queued microtasks while it
 * parses markup with an image, and Lexical commits its pending state from one,
 * which freezes the update in progress (#219).
 *
 * @param {string} html HTML to parse
 * @param {boolean} [keepFormatting] also keep the host's formatting (see host-formatting.js)
 * @returns {Document}
 */
export function parseHtml(html, keepFormatting = false) {
  const dom = new DOMParser().parseFromString(html, 'text/html');
  keepCodeLanguages(dom);
  if (keepFormatting) markHostStyles(dom);
  return dom;
}

/**
 * Parse an HTML string and convert it to Lexical nodes for the given editor.
 *
 * Must be called inside an `editor.update()` (or an `editorState` init
 * function) so Lexical's `$` helpers have an active editor state. Callers that
 * accept untrusted input should sanitize the HTML before passing it in (see
 * `sanitize-html.js`). HTML that may contain an image must not be parsed here:
 * call `parseHtml` before the update starts, then `$generateNodesFromDOM`.
 *
 * @param {import('lexical').LexicalEditor} editor active editor
 * @param {string} html HTML to convert
 * @param {boolean} [keepFormatting] also keep the host's formatting (see host-formatting.js)
 * @returns {import('lexical').LexicalNode[]} generated nodes
 */
export function htmlToNodes(editor, html, keepFormatting = false) {
  return $generateNodesFromDOM(editor, parseHtml(html, keepFormatting));
}
