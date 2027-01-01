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

// Lexical's own clipboard format. Another page can write it, so it is taken
// only when it is exactly what this editor last put on the clipboard (#282).
const LEXICAL_TYPE = 'application/x-lexical-editor';

// A code block holds text and line breaks alone, so only the plain text goes
// into one (#287).
function $inCodeBlock(selection) {
  return (
    $isRangeSelection(selection) &&
    [selection.anchor, selection.focus].some((point) => {
      const node = point.getNode();
      return node.getType() === 'code' || node.getParent()?.getType() === 'code';
    })
  );
}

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
  } else if (html && !$inCodeBlock(selection)) {
    $insertSanitized(editor, html, text);
  } else if (text) {
    selection.insertRawText(text);
  }
  return true;
}

/**
 * Paste what the editor itself copied or cut, with its images and tables. Must
 * be called from the paste command.
 * @param {object} editor the Lexical editor
 * @param {ClipboardEvent} event the paste
 * @param {{json: string, html: string}|null} own what was copied
 * @returns {boolean|null} what the command returns, or null for other content
 */
function pasteOwnCopy(editor, event, own) {
  if (!own) return null;
  const json = event.clipboardData.getData(LEXICAL_TYPE);
  // Unhandled, so that Lexical takes it.
  if (json === own.json) return false;
  // Firefox keeps only the HTML and the text: compare those, and hand Lexical
  // the JSON kept here.
  // Some systems wrap clipboard HTML, with comments around the copied part.
  const html = event.clipboardData.getData('text/html');
  const part = /<!--StartFragment-->([\s\S]*)<!--EndFragment-->/.exec(html)?.[1] ?? html;
  if (json || part !== own.html) return null;
  event.preventDefault();
  const clipboardData = { getData: (type) => (type === LEXICAL_TYPE ? own.json : '') };
  editor.dispatchCommand(PASTE_COMMAND, { clipboardData, preventDefault() {} });
  return true;
}

// What this editor last copied or cut, or null. Listens above the editor, so
// that Lexical has written the clipboard by then.
function useOwnCopy(editor) {
  const ownRef = useRef(null);

  useEffect(() => {
    const remember = (event) => {
      const root = editor.getRootElement();
      // The path, not the target: a cut has removed the target by now.
      // Firefox sends a copy of table cells to the body (TableKeysPlugin).
      const fromBody = event.target === document.body && document.activeElement === root;
      if (root && (fromBody || event.composedPath().includes(root))) {
        const json = event.clipboardData?.getData(LEXICAL_TYPE);
        ownRef.current = json ? { json, html: event.clipboardData.getData('text/html') } : null;
      }
    };
    let host = null;
    const listen = (method) => {
      host?.[method]('copy', remember);
      host?.[method]('cut', remember);
    };
    const offRoot = editor.registerRootListener((rootElement) => {
      listen('removeEventListener');
      // The document, or the shadow root that holds the editor
      host = rootElement ? rootElement.getRootNode() : null;
      listen('addEventListener');
    });
    return () => {
      listen('removeEventListener');
      offRoot();
    };
  }, [editor]);

  return ownRef;
}

// Sanitizes pasted, dropped and yanked HTML to the editor's supported node set,
// and provides a paste-as-plain-text path via Ctrl/Cmd+Shift+V. Content copied
// or cut in this editor is pasted whole.
export function PastePlugin() {
  const [editor] = useLexicalComposerContext();
  const plainTextNextRef = useRef(false);
  const ownCopyRef = useOwnCopy(editor);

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
        const asPlainText = plainTextNextRef.current || $inCodeBlock($getSelection());
        plainTextNextRef.current = false;

        const ownResult = asPlainText ? null : pasteOwnCopy(editor, event, ownCopyRef.current);
        if (ownResult !== null) return ownResult;

        // Plain-text path: explicit Ctrl/Cmd+Shift+V, a code block, or no HTML
        if (asPlainText || !html) {
          if (!text) {
            // With HTML or Lexical's JSON format alone, which another page can
            // write, nothing is pasted: Lexical would import it unfiltered.
            const unfiltered = Boolean(html || clipboardData.getData(LEXICAL_TYPE));
            if (unfiltered) event.preventDefault();
            return unfiltered;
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
  }, [editor, ownCopyRef]);

  return null;
}
