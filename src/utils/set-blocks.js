// set-blocks.js
import { $isQuoteNode } from '@lexical/rich-text';
import { $setBlocksType } from '@lexical/selection';
import { $isGridSelection, $isTableNode } from '@lexical/table';
import { $getRoot, $isDecoratorNode, $isElementNode, $isTextNode } from 'lexical';

// A rule, which Lexical takes for a block to change.
const $isRule = (node) => $isDecoratorNode(node) && !node.isInline();

// What a heading, a paragraph or code may not hold.
const $isBlockOnly = (node) => $isRule(node) || $isTableNode(node);

// Empty text, as put in front of a rule for Lexical (#419).
export const $isNoText = (node) => $isTextNode(node) && node.getTextContent() === '';

/**
 * A quote may hold a rule or a table, a heading or a paragraph may not: one that
 * came with a list item or a quote goes between two of them.
 * @param {object} block the block that may hold rules
 * @param {Function} create makes the block for what follows a rule
 */
export function $moveRulesOut(block, create) {
  const rule = block.getChildren().find($isBlockOnly);
  if (!rule) return;
  const rest = rule.getNextSiblings();
  block.insertAfter(rule);
  if (rest.length > 0) {
    const next = create();
    next.setFormat(block.getFormatType());
    next.setIndent(block.getIndent());
    next.append(...rest);
    rule.insertAfter(next);
    $moveRulesOut(next, create);
  }
  if (block.getChildren().every($isNoText)) block.remove();
}

/**
 * `$setBlocksType`, which replaces the first block of the document when the
 * selection's anchor is on the root, as it is beside a rule (#415). There a
 * caret changes nothing, and a selection starts in its first or last block.
 * It also throws at a rule, with the blocks half changed: all content gone, or a
 * page that freezes. So it does not get to see the rules (#417).
 * @param {object} selection the editor's selection
 * @param {Function} create makes the new block
 */
export function $setBlocks(selection, create) {
  if (selection?.anchor?.key === 'root') {
    if (selection.isCollapsed()) return;
    const blocks = selection.getNodes().filter((node) => $isElementNode(node) && !node.isInline());
    const isBackward = selection.isBackward();
    const block = blocks.at(isBackward ? -1 : 0);
    if (!block) return;
    selection.anchor.set(block.getKey(), isBackward ? block.getChildrenSize() : 0, 'element');
  }
  // The anchor and the nodes are all that it reads of a selection. Selected cells
  // list a merged one twice (#441), and from their anchor it would climb to what
  // holds the table: from the root there is nothing to climb to.
  const anchor = $isGridSelection(selection) ? { getNode: $getRoot } : selection.anchor;
  const nodes = () => [...new Set(selection.getNodes())].filter((node) => !$isRule(node));
  const made = [];
  $setBlocksType({ anchor, getNodes: nodes }, () => {
    made.push(create());
    return made.at(-1);
  });
  for (const block of made) {
    if (!$isQuoteNode(block)) $moveRulesOut(block, create);
  }
}
