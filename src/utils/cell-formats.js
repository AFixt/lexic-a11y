// cell-formats.js
// The text formats of selected table cells. Lexical toggles each cell on its
// own, which swaps a format between cells (#396).
import { $isGridSelection } from '@lexical/table';
import { $getSelection, $isTextNode } from 'lexical';

// The text of the selected cells that takes a format: none in a code block.
const $cellTexts = (selection) =>
  selection.getNodes().filter((node) => $isTextNode(node) && node.getParent().getType() !== 'code');

/**
 * Whether a format button is to show as pressed.
 * @param {object} selection a selection of table cells
 * @param {string} format a text format
 * @returns {boolean} whether all the text in the cells has it
 */
export function $cellsHaveFormat(selection, format) {
  const texts = $cellTexts(selection);
  return texts.length > 0 && texts.every((text) => text.hasFormat(format));
}

/**
 * Give all the text of the selected cells a format, or take it away when all of
 * it has it already.
 * @param {string} format a text format
 * @returns {boolean} whether cells were selected
 */
export function $formatCells(format) {
  const selection = $getSelection();
  if (!$isGridSelection(selection)) return false;
  const on = !$cellsHaveFormat(selection, format);
  for (const text of $cellTexts(selection)) {
    if (text.hasFormat(format) !== on) text.toggleFormat(format);
  }
  return true;
}
