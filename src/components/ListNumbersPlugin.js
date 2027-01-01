// ListNumbersPlugin.js
import { $isListItemNode, $isListNode, ListItemNode } from '@lexical/list';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useLayoutEffect } from 'react';

// An item that only holds a nested list has no number of its own.
const numberAfter = (item, value) => ($isListNode(item.getFirstChild()) ? value : value + 1);

function $renumber(list) {
  let value = list.getStart();
  for (const item of list.getChildren()) {
    if (!$isListItemNode(item)) continue;
    if (item.getValue() !== value) item.setValue(value);
    value = numberAfter(item, value);
  }
}

// Whether an item and the one after it have the numbers that follow from their neighbours.
function $isNumbered(item, list) {
  const previous = item.getPreviousSibling();
  const value = $isListItemNode(previous)
    ? numberAfter(previous, previous.getValue())
    : list.getStart();
  const next = item.getNextSibling();
  return (
    item.getValue() === value &&
    (!$isListItemNode(next) || next.getValue() === numberAfter(item, value))
  );
}

function $numberItem(item) {
  const list = item.getParent();
  if (!$isListNode(list)) return;
  if (!$isNumbered(item, list)) $renumber(list);
  if (list.getListType() !== 'check' && item.getChecked() != null) item.setChecked(undefined);
}

/**
 * Numbers list items in one pass. Lexical's own transform counts all the items
 * before each item, for every item of the list, once for each new item: a list
 * of 800 items froze the page for 45 seconds.
 */
export function ListNumbersPlugin() {
  const [editor] = useLexicalComposerContext();

  // Before the effect that loads the content. Not registerNodeTransform: it starts an
  // update, and content that loads in the same one is not reported to the host.
  useLayoutEffect(() => {
    const { transforms } = editor._nodes.get(ListItemNode.getType());
    transforms.clear();
    transforms.add($numberItem);
  }, [editor]);

  return null;
}
