// InsertBlockPlugin.js
import { $isListItemNode } from '@lexical/list';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $createHorizontalRuleNode,
  INSERT_HORIZONTAL_RULE_COMMAND,
} from '@lexical/react/LexicalHorizontalRuleNode';
import { $isHeadingNode, $isQuoteNode } from '@lexical/rich-text';
import { $createTableNodeWithDimensions, INSERT_TABLE_COMMAND } from '@lexical/table';
import { mergeRegister } from '@lexical/utils';
import {
  $createParagraphNode,
  $getSelection,
  $isRangeSelection,
  $isRootOrShadowRoot,
  $isTextNode,
  COMMAND_PRIORITY_LOW,
} from 'lexical';
import { useEffect } from 'react';

import { $ownBlock, $prepareInsert } from '../utils/insert-in-list';

// Whether the caret is at the start or the end of its block.
function $atEdge(point, block) {
  const node = point.getNode();
  const size = $isTextNode(node) ? node.getTextContentSize() : node.getChildrenSize();
  const isEnd = (descendant) => node.is(block) || node.is(descendant);
  return (
    (point.offset === 0 && isEnd(block.getFirstDescendant())) ||
    (point.offset === size && isEnd(block.getLastDescendant()))
  );
}

// Lexical's own commands split the block at the caret, also at its edge. That
// leaves an empty heading, quote or list, and at the end of a list item it puts
// the new block in front of the item. There, insert as a paste does instead.
function $insertBlock(editor, node) {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  const { key, offset, type } = selection.focus;
  const block = $ownBlock(selection.focus);
  if (!$isHeadingNode(block) && !$isQuoteNode(block) && !$isListItemNode(block)) return false;
  if (block.isEmpty() || !$atEdge(selection.focus, block)) return false;
  // The caret may end where it was, and WebKit then leaves the focus on the button
  editor.getRootElement()?.focus({ preventScroll: true });
  selection.anchor.set(key, offset, type);
  $prepareInsert(selection, [node]);
  selection.insertNodes([node]);
  // A line to go on typing in
  if (!node.getNextSibling() && $isRootOrShadowRoot(node.getParent())) {
    node.insertAfter($createParagraphNode());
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
