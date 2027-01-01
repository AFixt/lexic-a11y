// caret-line.js
import { $isTableCellNode, $isTableNode, $isTableRowNode } from '@lexical/table';
import {
  $createParagraphNode,
  $getRoot,
  $getSelection,
  $isDecoratorNode,
  $isElementNode,
  $isRangeSelection,
  $isRootNode,
  $isRootOrShadowRoot,
} from 'lexical';

// What Lexical takes for a block that it can split.
function $isSplittable(node) {
  if (!$isElementNode(node) || node.isInline() || !node.canBeEmpty()) return false;
  const first = node.getFirstChild();
  // Text and line breaks are in a line. An element or a decorator may not be.
  return !($isElementNode(first) || $isDecoratorNode(first)) || first.isInline();
}

// Is there a block above the caret that Lexical can split?
function $hasBlock(node) {
  for (let above = node; above && !$isRootOrShadowRoot(above); above = above.getParent()) {
    if ($isSplittable(above)) return true;
  }
  return false;
}

// Lexical removes a selection first, and splits where that leaves the caret. Only
// at a rule, or at a point without a block, can that be a place without one.
function $mayLoseTheBlock(selection) {
  return (
    [selection.anchor, selection.focus].some((point) => !$hasBlock(point.getNode())) ||
    selection.getNodes().some((node) => $isDecoratorNode(node) && !node.isInline())
  );
}

// Only the root and a cell hold paragraphs: not a table or a row, though they are
// shadow roots too.
const $holdsLines = (node) => $isRootNode(node) || $isTableCellNode(node);

function $addLine(node, offset) {
  const line = $createParagraphNode();
  if ($holdsLines(node)) {
    node.splice(Math.max(offset, 0), 0, [line]);
    return line;
  }
  const isBefore = offset <= 0 && ($isTableNode(node) || $isTableRowNode(node));
  let beside = node;
  while (!$holdsLines(beside.getParent())) beside = beside.getParent();
  if (isBefore) beside.insertBefore(line);
  else beside.insertAfter(line);
  return line;
}

/**
 * Lexical splits a block on Enter and paste. Where there is none above the caret
 * it adds paragraphs without end and freezes the page, or throws: on a table, a
 * row or a cell, beside a rule, or in an element that starts with one (#390).
 * Put an empty paragraph there for the caret.
 * @param {BaseSelection|null} selection the editor's selection
 * @returns {boolean} whether a line was added
 */
export function $addCaretLine(selection) {
  if (!$isRangeSelection(selection)) return false;
  if (!selection.isCollapsed()) {
    if (!$mayLoseTheBlock(selection)) return false;
    selection.removeText();
  }
  const { key, offset, type } = selection.anchor;
  const node = selection.anchor.getNode();
  // Lexical adds a paragraph to the root itself. An arrow key from a selected
  // rule can leave the caret before a start: before the root's, Enter replaces
  // all of the content, and elsewhere Lexical throws.
  if (key === 'root') {
    if (offset >= 0) return false;
  } else {
    if (offset < 0) {
      selection.anchor.set(key, 0, type);
      selection.focus.set(key, 0, type);
    }
    if ($hasBlock(node)) return false;
  }
  $addLine(node, offset).select();
  return true;
}

/**
 * Before a command that fills or changes the block of the caret: where there is
 * none, it takes the cell for one, or replaces all of the content (#390, #413).
 * On the root itself it would change the block beside the caret, and put a list
 * item into a heading. A selection is left as it is.
 * @returns {boolean} false, so that the command goes on
 */
export function $addLineAtCaret() {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false;
  const { key, offset } = selection.anchor;
  if (key === 'root') $addLine($getRoot(), offset).select();
  else $addCaretLine(selection);
  return false;
}
