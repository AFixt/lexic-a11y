// InsertBlockPlugin.js
import { $isLinkNode } from '@lexical/link';
import { $createListItemNode, $createListNode, $isListItemNode, $isListNode } from '@lexical/list';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $createHorizontalRuleNode,
  INSERT_HORIZONTAL_RULE_COMMAND,
} from '@lexical/react/LexicalHorizontalRuleNode';
import { $createQuoteNode, $isHeadingNode, $isQuoteNode } from '@lexical/rich-text';
import { $createTableNodeWithDimensions, INSERT_TABLE_COMMAND } from '@lexical/table';
import { $findMatchingParent, mergeRegister } from '@lexical/utils';
import {
  $createParagraphNode,
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  $isRootOrShadowRoot,
  $isTextNode,
  COMMAND_PRIORITY_LOW,
} from 'lexical';
import { useEffect } from 'react';

// Whether nothing of the block is in front of the point, or behind it.
function $isAt(point, block, isEnd) {
  const node = point.getNode();
  const size = $isTextNode(node) ? node.getTextContentSize() : node.getChildrenSize();
  if (point.offset !== (isEnd ? size : 0)) return false;
  for (let child = node; !child.is(block); child = child.getParent()) {
    if (isEnd ? child.getNextSibling() : child.getPreviousSibling()) return false;
  }
  return true;
}

// A split at the edge of a link leaves an empty link there (#404), and at the end
// of a paragraph it puts the link behind the new block (#422). From beside the
// link, the paragraph is split.
function $stepOutOfLink(point) {
  const link = $findMatchingParent(point.getNode(), $isLinkNode);
  if (!link) return;
  const isEnd = !$isAt(point, link, false);
  if (isEnd && !$isAt(point, link, true)) return;
  const index = link.getIndexWithinParent() + (isEnd ? 1 : 0);
  point.set(link.getParent().getKey(), index, 'element');
}

// A heading, a quote, a list item, or a block inside a quote
const $isHolder = (node) =>
  $isHeadingNode(node) ||
  $isQuoteNode(node) ||
  $isListItemNode(node) ||
  ($isElementNode(node) && !node.isInline() && $isQuoteNode(node.getParent()));

// The outermost of them that the point is at an edge of.
function $edgeBlock(point) {
  let edge = null;
  for (let node = point.getNode(); !$isRootOrShadowRoot(node); node = node.getParent()) {
    if (!$isHolder(node) || node.isEmpty()) continue;
    if ($isAt(point, node, false)) edge = { block: node, isAfter: false };
    else if ($isAt(point, node, true)) edge = { block: node, isAfter: true };
  }
  return edge;
}

// An item that only holds a nested list has no number of its own.
const $countNumbers = (items) => items.filter((item) => !$isListNode(item.getFirstChild())).length;

// An empty list or quote like this one, for what follows the first `count` nodes.
function $createRest(box, count) {
  if (!$isListNode(box)) return $createQuoteNode();
  const start = box.getStart() + $countNumbers(box.getChildren().slice(0, count));
  return $createListNode(box.getListType(), start);
}

// Cut the lists and quotes around a block, so that another block can stand
// beside it outside of them. No empty list, item or quote comes of it.
function $leaveBoxes(block, isAfter) {
  let ref = block;
  let after = isAfter;
  let tail = null;
  while ($isListItemNode(ref) || $isQuoteNode(ref.getParent())) {
    const box = ref.getParent();
    const children = box.getChildren();
    const index = ref.getIndexWithinParent() + (after ? 1 : 0);
    // A nested list is in an item of its own, which is cut too.
    const wrapper = $isListNode(box) && $isListItemNode(box.getParent()) ? box.getParent() : null;
    if (index > 0 && index < children.length) {
      tail = $createRest(box, index).append(...children.slice(index));
      if (wrapper) wrapper.insertAfter($createListItemNode().append(tail));
      else box.insertAfter(tail);
      after = true;
    } else {
      after = index > 0;
    }
    ref = wrapper ?? box;
  }
  return { ref, after, tail };
}

// A list that starts with a nested list would show an item without text there:
// the nested list moves up, into this list, or in front of it when it is of
// another type. One level at a time, so that nothing is removed with the item.
function $liftNested(list) {
  const wrapper = list.getFirstChild();
  const nested = wrapper?.getFirstChild();
  if (!$isListNode(nested)) return;
  const isSameType = nested.getListType() === list.getListType();
  if (isSameType) {
    for (const item of nested.getChildren()) wrapper.insertBefore(item);
    nested.remove();
  } else {
    list.insertBefore(nested);
  }
  if (wrapper.isEmpty()) wrapper.remove();
  if (!isSameType) $liftNested(nested);
  if (list.isEmpty()) list.remove();
  else $liftNested(list);
}

// Lexical's own commands split the block at the caret, also at its edge. That
// leaves an empty heading, quote or list, and at the end of a list item it puts
// the new block in front of the item. There, put the block beside it instead.
function $insertBlock(editor, node) {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  $stepOutOfLink(selection.focus);
  const { key, offset, type } = selection.focus;
  const edge = $edgeBlock(selection.focus);
  if (!edge) return false;
  // The caret may end where it was, and WebKit then leaves the focus on the button
  editor.getRootElement()?.focus({ preventScroll: true });
  selection.anchor.set(key, offset, type);
  const { ref, after, tail } = $leaveBoxes(edge.block, edge.isAfter);
  if (after) ref.insertAfter(node);
  else ref.insertBefore(node);
  if ($isListNode(tail)) $liftNested(tail);
  if (after) {
    // A line to go on typing in
    if (!node.getNextSibling() && $isRootOrShadowRoot(node.getParent())) {
      node.insertAfter($createParagraphNode());
    }
    node.getNextSibling()?.selectStart();
  }
  return true;
}

export function InsertBlockPlugin() {
  const [editor] = useLexicalComposerContext();
  useEffect(
    () =>
      mergeRegister(
        editor.registerCommand(
          INSERT_HORIZONTAL_RULE_COMMAND,
          () => $insertBlock(editor, $createHorizontalRuleNode()),
          COMMAND_PRIORITY_LOW,
        ),
        editor.registerCommand(
          INSERT_TABLE_COMMAND,
          ({ columns, rows, includeHeaders }) => {
            const table = $createTableNodeWithDimensions(
              Number(rows),
              Number(columns),
              includeHeaders,
            );
            if (!$insertBlock(editor, table)) return false;
            const first = table.getFirstDescendant();
            if ($isTextNode(first)) first.select();
            return true;
          },
          COMMAND_PRIORITY_LOW,
        ),
      ),
    [editor],
  );
  return null;
}
