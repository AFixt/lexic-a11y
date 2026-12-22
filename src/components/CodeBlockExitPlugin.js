// CodeBlockExitPlugin.js
import { $isCodeNode } from '@lexical/code';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $createParagraphNode,
  $getSelection,
  $isLineBreakNode,
  $isRangeSelection,
  COMMAND_PRIORITY_LOW,
  KEY_ARROW_DOWN_COMMAND,
} from 'lexical';
import { useEffect } from 'react';

/**
 * Whether a line of the code block follows the caret. Must run inside an editor
 * read or update.
 * @param {object} code the code block
 * @param {object} anchor the caret's point
 * @returns {boolean} true when the caret is not on the last line
 */
function $lineFollows(code, anchor) {
  const node = anchor.getNode();
  const rest =
    node === code ? code.getChildren().slice(anchor.offset) : [node, ...node.getNextSiblings()];
  return rest.some($isLineBreakNode);
}

/**
 * Leave a code block that ends the document: from its last line, move the caret
 * to a new paragraph after it. Must run inside an editor update.
 * @returns {boolean} whether the caret left the block
 */
export function $leaveTrailingCodeBlock() {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false;
  const { anchor } = selection;
  // Only a block at the top level: in a table cell the arrow keys already lead
  // somewhere.
  const code = anchor.getNode().getTopLevelElement();
  if (!$isCodeNode(code) || code.getNextSibling() !== null) return false;
  if ($lineFollows(code, anchor)) return false;
  const paragraph = $createParagraphNode();
  code.insertAfter(paragraph);
  paragraph.select();
  return true;
}

// Gives the keyboard a way out of a code block that ends the document. There
// was nothing after it to move to, so ArrowDown, Shift+Enter and Ctrl+Enter all
// stayed inside, and only pressing Enter three times left it (INV-560).
export function CodeBlockExitPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(
    () =>
      editor.registerCommand(
        KEY_ARROW_DOWN_COMMAND,
        (event) => {
          // With a modifier the key selects, jumps or moves lines.
          if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return false;
          if (event.isComposing || !$leaveTrailingCodeBlock()) return false;
          event.preventDefault();
          return true;
        },
        COMMAND_PRIORITY_LOW,
      ),
    [editor],
  );

  return null;
}
