// insert-in-list.js
import { $createListNode, $isListItemNode, $isListNode } from '@lexical/list';
import { $isHeadingNode, $isQuoteNode } from '@lexical/rich-text';
import { $findMatchingParent } from '@lexical/utils';
import { $createParagraphNode, $isDecoratorNode, $isElementNode } from 'lexical';

// Text, a line break, a link or an inline image
const $isInline = (node) =>
  $isElementNode(node) || $isDecoratorNode(node) ? node.isInline() : true;

// Whether Lexical joins the first inserted node to the item with the caret:
// a block that holds text, such as a paragraph or a heading.
const $joins = (node) => $isElementNode(node) && !node.isEmpty() && $isInline(node.getFirstChild());

const $isHeadingOrQuote = (node) => $isHeadingNode(node) || $isQuoteNode(node);

// Blocks at the start of a heading or a quote go in front of it. Lexical would
// replace the heading and then fail, and would make the quote a paragraph.
function $leaveBlockStart(selection) {
  if (!selection.isCollapsed()) selection.removeText();
  const { anchor, focus } = selection;
  const at = anchor.getNode();
  const block = $findMatchingParent(at, $isHeadingOrQuote);
  if (!block || block.isEmpty() || anchor.offset !== 0) return;
  if (!at.is(block) && !at.is(block.getFirstDescendant())) return;
  const paragraph = $createParagraphNode();
  block.insertBefore(paragraph);
  for (const point of [anchor, focus]) point.set(paragraph.getKey(), 0, 'element');
}

/**
 * Keep the order of nodes that go into a list. Lexical puts a list's items
 * behind the one with the caret, and then the next node behind the first of
 * them. With each item in a list of its own, the first is also the last.
 * @param {RangeSelection} selection where the nodes go
 * @param {LexicalNode[]} nodes what `selection.insertNodes` gets; changed in place
 */
function $splitListsForInsert(selection, nodes) {
  // Only when the caret's own block is the item, not a cell or a heading in it
  const $isBlock = (node) => $isElementNode(node) && !node.isInline();
  if (!$isListItemNode($findMatchingParent(selection.anchor.getNode(), $isBlock))) return;
  let at = nodes.findIndex((node) => !$isInline(node));
  if (at === 0 && $joins(nodes[0])) at = 1;
  while (at >= 0 && $isListNode(nodes[at])) {
    const list = nodes[at];
    const single = list
      .getChildren()
      .map((item) => $createListNode(list.getListType()).append(item));
    nodes.splice(at, 1, ...single);
    at += single.length;
  }
}

/**
 * Call before `selection.insertNodes(nodes)`.
 * @param {RangeSelection} selection where the nodes go; may move
 * @param {LexicalNode[]} nodes what goes in; may change in place
 */
export function $prepareInsert(selection, nodes) {
  if (nodes.every($isInline)) return;
  $leaveBlockStart(selection);
  $splitListsForInsert(selection, nodes);
}
