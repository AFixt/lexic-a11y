// TableKeysPlugin.js — Lexical 0.12 leaves no caret behind a table cell
// selection, so typed text was lost or landed outside the table (#250).
import { $isListItemNode } from '@lexical/list';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isGridSelection, $isTableCellNode, $isTableNode } from '@lexical/table';
import {
  $createParagraphNode,
  $getNodeByKey,
  $getSelection,
  $isRangeSelection,
  $isTextNode,
  COMMAND_PRIORITY_CRITICAL,
  DELETE_CHARACTER_COMMAND,
  DELETE_LINE_COMMAND,
  DELETE_WORD_COMMAND,
  KEY_BACKSPACE_COMMAND,
  KEY_DELETE_COMMAND,
  KEY_DOWN_COMMAND,
} from 'lexical';
import { useEffect } from 'react';

// Put a caret in a cell, and take the table's own highlight away. Lexical's
// clearHighlight() removes the selection in an update of its own, so the caret
// is set in one that runs after it.
function caretInCell(editor, tableKey, cellKey, atEnd) {
  editor.getElementByKey(tableKey)?.__lexicalTableSelection?.clearHighlight();
  editor.update(() => {
    const cell = $getNodeByKey(cellKey);
    if (atEnd) cell?.selectEnd();
    else cell?.selectStart();
  });
}

// Empty the selected cells and leave the caret in the first. A selection of the
// whole table is left to Lexical, which removes the table.
function $emptyCells(editor, selection) {
  const cells = selection.getNodes().filter($isTableCellNode);
  const table = $getNodeByKey(selection.gridKey);
  const all = table.getChildren().reduce((count, row) => count + row.getChildrenSize(), 0);
  if (cells.length === 0 || cells.length === all) return false;
  for (const cell of cells) {
    cell.clear().append($createParagraphNode());
  }
  caretInCell(editor, selection.gridKey, cells[0].getKey(), false);
  return true;
}

// Deleting backwards at the start of a block with text that follows a table: the
// block would move into the last cell. It does what it does without the table (a
// list item, quote or code block becomes a paragraph), and stays where it is.
function $stopAtTable(selection) {
  if (!selection.isCollapsed() || selection.anchor.offset !== 0) return false;
  let node = selection.anchor.getNode();
  const block = node.getTopLevelElement();
  if (!block || block.getTextContentSize() === 0) return false;
  let item = block;
  for (; !node.is(block); node = node.getParent()) {
    if (node.getPreviousSibling()) return false;
    if ($isListItemNode(node)) item = node;
  }
  if (!$isTableNode(block.getPreviousSibling())) return false;
  item.collapseAtStart(selection);
  return true;
}

// Is the caret at the very end of a block that a table follows? Deleting
// forwards from there would take the table's first cell (#259).
function $atEndBeforeTable(selection) {
  if (!selection.isCollapsed()) return false;
  let node = selection.anchor.getNode();
  const block = node.getTopLevelElement();
  if (!block || !$isTableNode(block.getNextSibling())) return false;
  const end = $isTextNode(node) ? node.getTextContentSize() : node.getChildrenSize();
  if (selection.anchor.offset !== end) return false;
  for (; !node.is(block); node = node.getParent()) {
    if (node.getNextSibling()) return false;
  }
  return true;
}

// Only spaces between the caret and the end of a block that a table follows? In
// WebKit the word behind them is the first cell's, so remove just the spaces.
function $dropSpacesBeforeTable({ anchor }) {
  const node = anchor.getNode();
  if (!$isTextNode(node) || !$isTableNode(node.getTopLevelElement()?.getNextSibling())) return;
  const rest = node.getTextContent().slice(anchor.offset);
  if (rest && !rest.trim() && !node.getNextSibling()) {
    node.spliceText(anchor.offset, rest.length, '', true);
  }
}

// Is the caret on an empty line that follows a table?
function $onEmptyLineAfterTable(selection) {
  const block = selection.anchor.getNode().getTopLevelElement();
  return (
    selection.isCollapsed() &&
    block?.getTextContentSize() === 0 &&
    $isTableNode(block.getPreviousSibling())
  );
}

/**
 * Keys that Lexical's table selection handles badly. It must be mounted before
 * the table plugins, so that its commands run first.
 */
export function TableKeysPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    const onDelete = (event) => {
      const selection = $getSelection();
      const handled = $isGridSelection(selection) && $emptyCells(editor, selection);
      if (handled) event.preventDefault();
      return handled;
    };

    const onDeleteCharacter = (isBackward) => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return false;
      return isBackward ? $stopAtTable(selection) : $atEndBeforeTable(selection);
    };

    // A word or a line. On an empty line it would delete from the last cell, so
    // it does what Backspace alone does there.
    const onDeleteMore = (isBackward) => {
      const selection = $getSelection();
      if (isBackward && $isRangeSelection(selection) && $onEmptyLineAfterTable(selection)) {
        return editor.dispatchCommand(DELETE_CHARACTER_COMMAND, true);
      }
      if (!isBackward && $isRangeSelection(selection)) $dropSpacesBeforeTable(selection);
      return onDeleteCharacter(isBackward);
    };

    // A typed character goes to the end of the cell that the selection reached.
    const onKeyDown = (event) => {
      const selection = $getSelection();
      const typed = event.key.length === 1 && !event.ctrlKey && !event.metaKey;
      if (typed && $isGridSelection(selection)) {
        caretInCell(editor, selection.gridKey, selection.focus.key, true);
      }
      return false;
    };

    const unregister = [
      [KEY_BACKSPACE_COMMAND, onDelete],
      [KEY_DELETE_COMMAND, onDelete],
      [KEY_DOWN_COMMAND, onKeyDown],
      [DELETE_CHARACTER_COMMAND, onDeleteCharacter],
      [DELETE_WORD_COMMAND, onDeleteMore],
      [DELETE_LINE_COMMAND, onDeleteMore],
    ].map(([command, handler]) =>
      editor.registerCommand(command, handler, COMMAND_PRIORITY_CRITICAL),
    );
    return () => unregister.forEach((off) => off());
  }, [editor]);

  return null;
}
