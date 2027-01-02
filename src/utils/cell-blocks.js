// cell-blocks.js
// Where the content of selected table cells stands, for the heading, quote and
// code buttons (#441).
import { $isTableCellNode } from '@lexical/table';
import { $isDecoratorNode, $isElementNode, $isLineBreakNode, $isTextNode } from 'lexical';

// The nearest node of a kind that holds this one inside its cell.
function $inCell(node, isKind) {
  for (let at = node; at && !$isTableCellNode(at); at = at.getParent()) {
    if (isKind(at)) return at;
  }
  return null;
}

// What the lines of the cells hold, an image too, and their empty lines. A rule
// stands beside a line, not in one.
const $isContent = (node) =>
  $isTextNode(node) ||
  $isLineBreakNode(node) ||
  ($isDecoratorNode(node) && node.isInline()) ||
  ($isElementNode(node) && node.isEmpty());

const $contents = (selection) => selection.getNodes().filter($isContent);

/**
 * @param {object} selection a selection of table cells
 * @param {Function} isKind whether a node is of the kind
 * @returns {object[]} the nodes of the kind that hold content of the cells
 */
export const $kindsInCells = (selection, isKind) => [
  ...new Set(
    $contents(selection)
      .map((node) => $inCell(node, isKind))
      .filter(Boolean),
  ),
];

/**
 * Whether a button is to show as pressed.
 * @param {object} selection a selection of table cells
 * @param {Function} isKind whether a node is of the kind
 * @returns {boolean} whether all the content of the cells is in one of the kind
 */
export function $cellsAreIn(selection, isKind) {
  const contents = $contents(selection);
  return contents.length > 0 && contents.every((node) => $inCell(node, isKind));
}
