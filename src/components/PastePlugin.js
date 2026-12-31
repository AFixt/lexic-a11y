// PastePlugin.js
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_HIGH,
  CONTROLLED_TEXT_INSERTION_COMMAND,
  PASTE_COMMAND,
} from 'lexical';
import { useEffect, useRef } from 'react';

import { htmlToNodes } from '../utils/html-to-nodes';
import { sanitizePastedHtml } from '../utils/sanitize-html';

// Marks a drag that starts in this editor, so moving its own content is left to
// Lexical. The value is new for each drag, so another page cannot supply it.
const DRAG_MARK = 'application/x-lexic-a11y-drag';

// Sanitize HTML and insert it at the selection. Falls back to the plain text, so
// the content is never lost. Must run inside an editor update.
function $insertSanitized(editor, html, text) {
  try {
    const nodes = htmlToNodes(editor, sanitizePastedHtml(html));
    const selection = $getSelection();
    if ($isRangeSelection(selection)) {
      selection.insertNodes(nodes);
    }
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      console.error('Error sanitizing pasted content:', error);
    }
    const selection = $getSelection();
    if ($isRangeSelection(selection) && text) {
      selection.insertRawText(text);
    }
  }
}

/**
 * Insert what a drop, a yank or a text replacement brings, filtered as a paste
 * is. Lexical would import the raw HTML, or its own JSON format, which another
 * page can write. Must run inside an editor update.
 * @param {object} editor the Lexical editor
 * @param {InputEvent} event the `beforeinput` event with a `dataTransfer`
 * @returns {boolean} whether there was a range selection to insert at
 */
function $insertTransferred(editor, event) {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  const { inputType, dataTransfer } = event;
  const text = dataTransfer.getData('text/plain') || dataTransfer.getData('text/uri-list');
  const html = dataTransfer.getData('text/html');

  if (inputType === 'insertReplacementText') {
    // A correction keeps the formatting of the word it replaces.
    selection.insertText(text);
  } else if (html) {
    $insertSanitized(editor, html, text);
  } else if (text) {
    selection.insertRawText(text);
  }
  return true;
}

// Sanitizes pasted, dropped and yanked HTML to the editor's supported node set,
// and provides a paste-as-plain-text path via Ctrl/Cmd+Shift+V.
export function PastePlugin() {
  const [editor] = useLexicalComposerContext();
  const plainTextNextRef = useRef(false);

  // Track Ctrl/Cmd+Shift+V so the next paste is treated as plain text.
  // Scope the listener to the editor root so the shortcut only arms this editor.
  useEffect(() => {
    const handleKeyDown = (e) => {
      const isMac = navigator.platform.toUpperCase().includes('MAC');
      const mod = isMac ? e.metaKey : e.ctrlKey;
      if (mod && e.shiftKey && e.key.toLowerCase() === 'v') {
        plainTextNextRef.current = true;
        // Reset if no paste event follows shortly
        setTimeout(() => {
          plainTextNextRef.current = false;
        }, 1000);
      }
    };

    return editor.registerRootListener((rootElement, prevRootElement) => {
      if (prevRootElement) {
        prevRootElement.removeEventListener('keydown', handleKeyDown);
      }
      if (rootElement) {
        rootElement.addEventListener('keydown', handleKeyDown);
      }
    });
  }, [editor]);

  useEffect(() => {
    let dragId = null;
    let ownDrop = false;
    const startDrag = (e) => {
      dragId = window.crypto.getRandomValues(new Uint32Array(2)).join('-');
      e.dataTransfer?.setData(DRAG_MARK, dragId);
    };
    // Read from `drop`: WebKit leaves the mark out of the `beforeinput` that
    // follows.
    const drop = (e) => {
      ownDrop = dragId !== null && e.dataTransfer?.getData(DRAG_MARK) === dragId;
    };
    const endDrag = () => {
      dragId = null;
    };
    const offRoot = editor.registerRootListener((rootElement, prevRootElement) => {
      if (prevRootElement) {
        prevRootElement.removeEventListener('dragstart', startDrag);
        prevRootElement.removeEventListener('drop', drop);
        prevRootElement.removeEventListener('dragend', endDrag);
      }
      if (rootElement) {
        rootElement.addEventListener('dragstart', startDrag);
        rootElement.addEventListener('drop', drop);
        rootElement.addEventListener('dragend', endDrag);
      }
    });
    const offInsert = editor.registerCommand(
      CONTROLLED_TEXT_INSERTION_COMMAND,
      (event) => {
        // A string, or typing with no transferred data: not ours.
        if (!event?.dataTransfer) return false;
        if (ownDrop && event.inputType === 'insertFromDrop') {
          ownDrop = false;
          return false;
        }
        return $insertTransferred(editor, event);
      },
      COMMAND_PRIORITY_HIGH,
    );
    return () => {
      offRoot();
      offInsert();
    };
  }, [editor]);

  useEffect(() => {
    return editor.registerCommand(
      PASTE_COMMAND,
      (event) => {
        const clipboardData = event && event.clipboardData ? event.clipboardData : null;
        if (!clipboardData) return false;

        const html = clipboardData.getData('text/html');
        const text = clipboardData.getData('text/plain');
        const asPlainText = plainTextNextRef.current;
        plainTextNextRef.current = false;

        // Plain-text path: explicit Ctrl/Cmd+Shift+V, or no HTML available
        if (asPlainText || !html) {
          if (!text) {
            // With Lexical's JSON format alone, which another page can write,
            // nothing is pasted: Lexical would import it unfiltered.
            const onlyLexical = Boolean(clipboardData.getData('application/x-lexical-editor'));
            if (onlyLexical) event.preventDefault();
            return onlyLexical;
          }
          event.preventDefault();
          editor.update(() => {
            const selection = $getSelection();
            if ($isRangeSelection(selection)) {
              selection.insertRawText(text);
            }
          });
          return true;
        }

        // Rich path: sanitize, then convert to supported Lexical nodes
        event.preventDefault();
        editor.update(() => $insertSanitized(editor, html, text));
        return true;
      },
      COMMAND_PRIORITY_HIGH,
    );
  }, [editor]);

  return null;
}
