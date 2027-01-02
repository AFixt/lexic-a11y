// TableKeysPlugin.js — Lexical 0.12 leaves no caret behind a table cell
// selection, so typed text was lost or landed outside the table (#250).
import {
  $isListItemNode,
  $isListNode,
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
} from '@lexical/list';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $getTableCellNodeFromLexicalNode,
  $isGridSelection,
  $isTableCellNode,
  $isTableNode,
} from '@lexical/table';
import {
  $createParagraphNode,
  $getNodeByKey,
  $getRoot,
  $getSelection,
  $isDecoratorNode,
  $isElementNode,
  $isParagraphNode,
  $isRangeSelection,
  $isTextNode,
  COMMAND_PRIORITY_CRITICAL,
  COPY_COMMAND,
  CUT_COMMAND,
  DELETE_CHARACTER_COMMAND,
  DELETE_LINE_COMMAND,
  DELETE_WORD_COMMAND,
  INSERT_LINE_BREAK_COMMAND,
  INSERT_PARAGRAPH_COMMAND,
  KEY_BACKSPACE_COMMAND,
  KEY_DELETE_COMMAND,
  KEY_DOWN_COMMAND,
  KEY_TAB_COMMAND,
  PASTE_COMMAND,
  SELECTION_CHANGE_COMMAND,
} from 'lexical';
import { useEffect } from 'react';

import { $addCaretLine, $addLineAtCaret } from '../utils/caret-line';
import { $turnForward } from '../utils/turn-forward';

// Put a caret in a cell or a line, and take the table's own highlight away. Lexical's
// clearHighlight() removes the selection in an update of its own, so the caret
// is set in one that runs after it.
export function caretInCell(editor, tableKey, cellKey, atEnd) {
  editor.getElementByKey(tableKey)?.__lexicalTableSelection?.clearHighlight();
  editor.update(() => {
    const cell = $getNodeByKey(cellKey);
    if (atEnd) cell?.selectEnd();
    else cell?.selectStart();
  });
}

// Remove a table and leave the caret where it stood: at the start of the text
// behind it, or on a new line. Lexical puts it at the start of the document (#400).
function $removeTable(editor, table) {
  const next = table.getNextSibling();
  const takesCaret = $isElementNode(next) && !$isTableNode(next) && !$isListNode(next);
  const line = takesCaret ? next : $createParagraphNode();
  if (!takesCaret) table.insertBefore(line);
  caretInCell(editor, table.getKey(), line.getKey(), false);
  table.remove();
}

// Empty the selected cells and leave the caret in the first. With every cell
// selected the table goes.
function $emptyCells(editor, selection) {
  const cells = selection.getNodes().filter($isTableCellNode);
  const table = $getNodeByKey(selection.gridKey);
  const all = table.getChildren().reduce((count, row) => count + row.getChildrenSize(), 0);
  if (cells.length === 0) return false;
  if (cells.length === all) {
    $removeTable(editor, table);
    return true;
  }
  for (const cell of cells) {
    cell.clear().append($createParagraphNode());
  }
  caretInCell(editor, selection.gridKey, cells[0].getKey(), false);
  return true;
}

// An image or a rule has no text, but is content (#399).
const $holdsDecorator = (node) =>
  $isDecoratorNode(node) || ($isElementNode(node) && node.getChildren().some($holdsDecorator));

// Deleting backwards at the start of a block with content that follows a table:
// the block would move into the last cell. It does what it does without the table
// (a list item, quote or code block becomes a paragraph), and stays where it is.
function $stopAtTable(selection) {
  if (!selection.isCollapsed() || selection.anchor.offset !== 0) return false;
  let node = selection.anchor.getNode();
  const block = node.getTopLevelElement();
  if (!block || (block.getTextContentSize() === 0 && !$holdsDecorator(block))) return false;
  let item = block;
  for (; !node.is(block); node = node.getParent()) {
    if (node.getPreviousSibling()) return false;
    if ($isListItemNode(node)) item = node;
  }
  if (!$isTableNode(block.getPreviousSibling())) return false;
  // A paragraph's collapseAtStart only removes it, with all of its text, when it
  // starts with white space (#399).
  if (!$isParagraphNode(item)) item.collapseAtStart(selection);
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

// WebKit ends a triple click at the start of the next block, which can be the
// next cell. Lexical would then select both cells. Keep to the one clicked.
function $keepToClickedCell() {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || selection.isCollapsed()) return;
  const cell = $getTableCellNodeFromLexicalNode(selection.anchor.getNode());
  if (!cell || cell.is($getTableCellNodeFromLexicalNode(selection.focus.getNode()))) return;
  const last = cell.getLastDescendant();
  if ($isTextNode(last)) selection.focus.set(last.getKey(), last.getTextContentSize(), 'text');
  else selection.focus.set(cell.getKey(), cell.getChildrenSize(), 'element');
}

// A selection that goes from the text into a table holds the whole table, but
// ends inside it: Lexical then leaves the last cell's text, or a table without
// rows. End it in an empty paragraph on the table's far side instead, and
// return whether that was done.
function $endBeyondTable() {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || selection.isCollapsed()) return false;
  const [start, end] = selection.isBackward()
    ? [selection.focus, selection.anchor]
    : [selection.anchor, selection.focus];
  // Not getTopLevelElement(): in a table it stops at the cell.
  const block = (point) => [point.getNode(), ...point.getNode().getParents()].at(-2);
  const first = block(start);
  const last = block(end);
  if (!first || !last || first.is(last)) return false;
  if ($isTableNode(last)) {
    const after = $createParagraphNode();
    last.insertAfter(after);
    end.set(after.getKey(), 0, 'element');
  }
  if ($isTableNode(first)) {
    const before = $createParagraphNode();
    first.insertBefore(before);
    start.set(before.getKey(), 0, 'element');
  }
  return $isTableNode(first) || $isTableNode(last);
}

// Is this Ctrl+A, or Cmd+A, on a content that starts with a table, with the
// caret outside any table?
function $selectsAllFromTable(event) {
  if (event.keyCode !== 65 || !(event.ctrlKey || event.metaKey) || event.altKey) return false;
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !$isTableNode($getRoot().getFirstChild())) return false;
  return !$getTableCellNodeFromLexicalNode(selection.anchor.getNode());
}

// Lexical freezes or loses the selection when it pastes over one that ends in a
// table, so that one is emptied first, if there is text to put in (#307). Over
// one that runs backwards it pastes nothing, so that one is turned round (#310).
function $preparePaste(event) {
  const data = event?.clipboardData;
  const types = ['text/plain', 'text/html', 'text/uri-list'];
  const hasText = types.some((type) => data?.getData(type));
  const selection = $getSelection();
  if (hasText) $readyForInsert();
  else $turnForward(selection);
  return false;
}

// Lexical's text of selected cells is the text of the table, its rows and its
// cells, one after the other. Give each row one line, with tabs between cells.
function $cellsAsText(selection) {
  // Lexical lists a merged cell once for each place it covers, and the cells of
  // a table in a cell beside that cell, which holds their text already (#403).
  const cells = new Map();
  for (const node of selection.getNodes().filter($isTableCellNode)) cells.set(node.getKey(), node);
  const isInner = (cell) => cell.getParents().some((parent) => cells.has(parent.getKey()));
  const rows = new Map();
  for (const cell of [...cells.values()].filter((each) => !isInner(each))) {
    const row = cell.getParentOrThrow().getKey();
    const text = cell.getTextContent().replace(/\s*\n\s*/g, ' ');
    rows.set(row, [...(rows.get(row) ?? []), text]);
  }
  return [...rows.values()].map((cells) => cells.join('\t')).join('\n');
}

// Before an image or a link goes in: Lexical freezes over a selection that ends
// in a table, and loses one that runs upwards, so handle it as a paste (#318).
export function $readyForInsert() {
  if ($endBeyondTable()) $getSelection().removeText();
  else $turnForward($getSelection());
}

// Lexical listens for the release of the mouse from the next task on. A tap on a
// trackpad or a click by voice control can be over by then, and Lexical would
// select cells with every later mouse move. Tell it about the release again.
function endShortClick({ currentTarget, target }) {
  // Not for a cell of the host page that the editor stands in.
  if (!currentTarget.contains(target.closest('td, th'))) return;
  let released = false;
  const release = () => {
    released = true;
  };
  window.addEventListener('mouseup', release, { once: true });
  setTimeout(() => {
    window.removeEventListener('mouseup', release);
    // On an element: listeners of the host page may look at the target.
    if (released) document.body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });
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
      // Ctrl, Option or Cmd with Backspace or Delete, on cells (#400).
      if ($isGridSelection(selection)) return $emptyCells(editor, selection);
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
      tripleClick = false;
      // Kept over the modifier keys, until the next other key.
      if (!['Control', 'Meta', 'Shift', 'Alt'].includes(event.key)) {
        selectedAll = $selectsAllFromTable(event);
      }
      const selection = $getSelection();
      // An input method sends keyCode 229, on Windows with the key 'Process'.
      const plain = !event.ctrlKey && !event.metaKey;
      const composes = plain && event.keyCode === 229;
      const typed = composes || (plain && event.key.length === 1);
      if (typed && $isGridSelection(selection)) {
        caretInCell(editor, selection.gridKey, selection.focus.key, true);
      }
      if (typed || ['Backspace', 'Delete', 'Enter'].includes(event.key)) $endBeyondTable();
      // Over an upward selection Lexical leaves its zero-width space in the text.
      if (composes) $turnForward($getSelection());
      return false;
    };

    let tripleClick = false;
    let selectedAll = false;
    const onMouseDown = (event) => {
      tripleClick = event.detail === 3;
      selectedAll = false;
    };
    const offRoot = editor.registerRootListener((root, previous) => {
      previous?.removeEventListener('mousedown', onMouseDown);
      previous?.removeEventListener('mousedown', endShortClick);
      root?.addEventListener('mousedown', onMouseDown);
      root?.addEventListener('mousedown', endShortClick);
    });
    const onSelectionChange = () => {
      if (tripleClick) $keepToClickedCell();
      // Such a Select All starts in the first cell, and Lexical's table code
      // would cut it down to that table (#311). Keep that code out.
      return selectedAll;
    };

    // Cut and paste replace the selection too, without a key that says so.
    const onCopy = () => {
      const selection = $getSelection();
      if ($isGridSelection(selection)) selection.getTextContent = () => $cellsAsText(selection);
      return false;
    };
    const onCut = (event) => {
      $endBeyondTable();
      if (!$isGridSelection($getSelection())) return false;
      // Lexical copies selected cells on cut, but leaves their text.
      editor.dispatchCommand(COPY_COMMAND, event);
      // Not the cut event itself: Lexical stops it when a whole table goes, and
      // the editor would not remember what it cut (PastePlugin).
      const key = { preventDefault() {}, stopPropagation() {} };
      editor.update(() => editor.dispatchCommand(KEY_DELETE_COMMAND, key));
      return true;
    };
    // Firefox has no browser selection over cells in a row, so it sends copy,
    // cut and paste to the body, where Lexical does not listen.
    const onBodyClipboard = (event) => {
      const root = editor.getRootElement();
      if (event.target !== document.body || document.activeElement !== root) return;
      editor.update(() => {
        if (!$isGridSelection($getSelection())) return;
        const commands = { copy: COPY_COMMAND, cut: CUT_COMMAND, paste: PASTE_COMMAND };
        editor.dispatchCommand(commands[event.type], event);
      });
    };
    document.addEventListener('copy', onBodyClipboard, true);
    document.addEventListener('cut', onBodyClipboard, true);
    document.addEventListener('paste', onBodyClipboard, true);

    // Lexical loses an upward selection here too, and inserts nothing (#317).
    const onLineBreak = () => {
      $turnForward($getSelection());
      return false;
    };

    // Tab moves the caret to the next cell, but nothing scrolls a wide table to it.
    const onTab = () => {
      const show = () => {
        const { anchorNode } = window.getSelection();
        // In an empty cell the caret is on the cell itself.
        const element = anchorNode instanceof Element ? anchorNode : anchorNode?.parentElement;
        const cell = element?.closest('td, th');
        // The editor itself can be in a table cell of the host page.
        if (editor.getRootElement()?.contains(cell)) {
          cell.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        }
      };
      editor.update(() => {}, { onUpdate: show });
      return false;
    };

    const unregister = [
      [KEY_TAB_COMMAND, onTab],
      // The new line is the break that was asked for.
      [INSERT_LINE_BREAK_COMMAND, (arg) => $addCaretLine($getSelection()) || onLineBreak(arg)],
      [INSERT_PARAGRAPH_COMMAND, () => $addCaretLine($getSelection())],
      [INSERT_UNORDERED_LIST_COMMAND, $addLineAtCaret],
      [INSERT_ORDERED_LIST_COMMAND, $addLineAtCaret],
      [SELECTION_CHANGE_COMMAND, onSelectionChange],
      [COPY_COMMAND, onCopy],
      [CUT_COMMAND, onCut],
      [PASTE_COMMAND, $preparePaste],
      [KEY_BACKSPACE_COMMAND, onDelete],
      [KEY_DELETE_COMMAND, onDelete],
      [KEY_DOWN_COMMAND, onKeyDown],
      [DELETE_CHARACTER_COMMAND, onDeleteCharacter],
      [DELETE_WORD_COMMAND, onDeleteMore],
      [DELETE_LINE_COMMAND, onDeleteMore],
    ].map(([command, handler]) =>
      editor.registerCommand(command, handler, COMMAND_PRIORITY_CRITICAL),
    );
    return () => {
      document.removeEventListener('copy', onBodyClipboard, true);
      document.removeEventListener('cut', onBodyClipboard, true);
      document.removeEventListener('paste', onBodyClipboard, true);
      offRoot();
      unregister.forEach((off) => off());
    };
  }, [editor]);

  return null;
}
