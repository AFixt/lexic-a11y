// caret-line.js
import { $createListItemNode, $isListItemNode } from '@lexical/list';
import { $isGridSelection, $isTableCellNode, $isTableNode } from '@lexical/table';
import {
  $createParagraphNode,
  $createTextNode,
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

// The block above the caret that Lexical does not take for one only because it
// starts with a rule or a table.
function $blockBehind(node) {
  for (let above = node; above && !$isRootOrShadowRoot(above); above = above.getParent()) {
    if ($isElementNode(above) && !above.isInline() && above.canBeEmpty()) {
      const first = above.getFirstChild();
      if ($isDecoratorNode(first) || $isTableNode(first)) return above;
    }
  }
  return null;
}

// Empty text in front makes Lexical take it for a block, so that it splits and
// changes it as any other (#419). Lexical removes the text again by itself.
const $showBlock = (block) => block.getFirstChild().insertBefore($createTextNode(''));

// The blocks above these nodes that Lexical does not see.
const $hiddenBlocks = (nodes) =>
  new Set(
    nodes
      .filter((node) => !$hasBlock(node))
      .map($blockBehind)
      .filter(Boolean),
  );

// Is nothing of the block in front of the point?
function $isAtStart(point, block) {
  if (point.offset > 0) return false;
  for (let at = point.getNode(); at !== block; at = at.getParent()) {
    if (at.getPreviousSibling()) return false;
  }
  return true;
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
  // A caret at a start gets its line in front, also of a list or a heading.
  const isBefore = offset <= 0;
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
 * @param {boolean} [forBlock] whether the line is for a block of another kind,
 * which goes in front of a list and not into it
 * @returns {boolean} whether a line was added
 */
export function $addCaretLine(selection, forBlock = false) {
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
    const block = $blockBehind(node);
    if (block && !$isAtStart(selection.anchor, block)) {
      $showBlock(block);
      return false;
    }
    // At its start an item gets the line as an item of its own, in the list.
    if (!forBlock && $isListItemNode(block)) {
      const item = $createListItemNode(block.getChecked() === undefined ? undefined : false);
      block.insertBefore(item);
      item.select();
      return true;
    }
  }
  $addLine(node, offset).select();
  return true;
}

/**
 * Before a command that fills or changes the block of the caret: where there is
 * none, it takes the cell for one, or replaces all of the content (#390, #413).
 * On the root itself it would change the block beside the caret, and put a list
 * item into a heading. A block that starts with a rule or a table is changed as
 * any other (#419), in selected cells too. A selection is left as it is.
 * @returns {boolean} false, so that the command goes on
 */
export function $addLineAtCaret() {
  const selection = $getSelection();
  // A row and a table end the search, so only blocks inside the cells are found.
  if ($isGridSelection(selection)) $hiddenBlocks(selection.getNodes()).forEach($showBlock);
  if (!$isRangeSelection(selection)) return false;
  const ends = [selection.anchor.getNode(), selection.focus.getNode()];
  for (const block of $hiddenBlocks([...selection.getNodes(), ...ends])) {
    // With the caret in front of all of it, the new block goes in front.
    if (!selection.isCollapsed() || !$isAtStart(selection.anchor, block)) $showBlock(block);
  }
  if (!selection.isCollapsed()) return false;
  const { key, offset } = selection.anchor;
  if (key === 'root') $addLine($getRoot(), offset).select();
  else $addCaretLine(selection, true);
  return false;
}
