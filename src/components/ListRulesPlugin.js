// ListRulesPlugin.js — what the list commands do beside a horizontal rule (#437).
import {
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
  REMOVE_LIST_COMMAND,
  insertList,
  removeList,
} from '@lexical/list';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { HorizontalRuleNode } from '@lexical/react/LexicalHorizontalRuleNode';
import { $isTableCellNode, TableNode } from '@lexical/table';
import {
  $createParagraphNode,
  $getSelection,
  $isParagraphNode,
  $nodesOfType,
  COMMAND_PRIORITY_NORMAL,
} from 'lexical';
import { useEffect } from 'react';

import { $moveRulesOut } from '../utils/set-blocks';

const $isRuleInCell = (node) =>
  node instanceof HorizontalRuleNode && $isTableCellNode(node.getParent());

// Lexical's insertList makes a list of the parent of each selected leaf. For a
// rule that stands in a cell that is the cell: it left its table, lost its
// content at the next press, or the page froze. So it does not see these rules.
function insertBesideRules(editor, type) {
  const selection = $getSelection();
  if (!selection) return false;
  const { getNodes } = selection;
  selection.getNodes = () => getNodes.call(selection).filter((node) => !$isRuleInCell(node));
  insertList(editor, type);
  // Queued behind the update that insertList queues.
  editor.update(() => {
    delete selection.getNodes;
  });
  return true;
}

// removeList makes a paragraph of each item, also of one that holds a rule or a
// table.
function removeAroundRules(editor) {
  removeList(editor);
  editor.update(() => {
    for (const node of [...$nodesOfType(HorizontalRuleNode), ...$nodesOfType(TableNode)]) {
      const block = node.getParent();
      if ($isParagraphNode(block)) $moveRulesOut(block, $createParagraphNode);
    }
  });
  return true;
}

// Takes the list commands before the ListPlugin does.
export function ListRulesPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    const unregister = [
      [INSERT_UNORDERED_LIST_COMMAND, () => insertBesideRules(editor, 'bullet')],
      [INSERT_ORDERED_LIST_COMMAND, () => insertBesideRules(editor, 'number')],
      [REMOVE_LIST_COMMAND, () => removeAroundRules(editor)],
    ].map(([command, handler]) =>
      editor.registerCommand(command, handler, COMMAND_PRIORITY_NORMAL),
    );
    return () => {
      for (const stop of unregister) stop();
    };
  }, [editor]);

  return null;
}
