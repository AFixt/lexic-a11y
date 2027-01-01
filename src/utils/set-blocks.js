// set-blocks.js
import { $setBlocksType } from '@lexical/selection';
import { $isElementNode } from 'lexical';

/**
 * `$setBlocksType`, which replaces the first block of the document when the
 * selection's anchor is on the root, as it is beside a rule (#415). There a
 * caret changes nothing, and a selection starts in its first or last block.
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
  $setBlocksType(selection, create);
}
