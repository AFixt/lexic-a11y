// InlineDecoratorTypingPlugin.js
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $moveCharacter, $shouldOverrideDefaultCharacterSelection } from '@lexical/selection';
import { mergeRegister } from '@lexical/utils';
import {
  $createNodeSelection,
  $createParagraphNode,
  $createRangeSelection,
  $getNearestNodeFromDOMNode,
  $getRoot,
  $getSelection,
  $isDecoratorNode,
  $isElementNode,
  $isLineBreakNode,
  $isNodeSelection,
  $isRangeSelection,
  $isTextNode,
  $setSelection,
  CLICK_COMMAND,
  COMMAND_PRIORITY_CRITICAL,
  COMMAND_PRIORITY_HIGH,
  COMMAND_PRIORITY_LOW,
  COPY_COMMAND,
  CUT_COMMAND,
  DELETE_LINE_COMMAND,
  DELETE_WORD_COMMAND,
  KEY_ARROW_LEFT_COMMAND,
  KEY_ARROW_RIGHT_COMMAND,
  KEY_BACKSPACE_COMMAND,
  KEY_DELETE_COMMAND,
  KEY_DOWN_COMMAND,
  KEY_ENTER_COMMAND,
  SELECTION_CHANGE_COMMAND,
} from 'lexical';
import { useEffect, useRef } from 'react';

// Whether the text at a node runs from right to left. A rule has no direction of
// its own: the block beside it tells.
function $isRightToLeft(node) {
  const isRule = $isDecoratorNode(node) && !node.isInline();
  const near = isRule ? (node.getPreviousSibling() ?? node.getNextSibling()) : node;
  for (let at = near; at; at = at.getParent()) {
    if ($isElementNode(at) && at.getDirection()) return at.getDirection() === 'rtl';
  }
  return false;
}

function isInlineDecorator(node) {
  return $isDecoratorNode(node) && node.isInline();
}

/**
 * Put a collapsed caret immediately before or after a node. Must run inside
 * an editor update.
 * @param {object} node the node to sit beside
 * @param {boolean} before place the caret before the node rather than after
 * @returns {object} the new range selection
 */
function $selectBeside(node, before) {
  const parent = node.getParentOrThrow();
  const offset = node.getIndexWithinParent() + (before ? 0 : 1);
  const range = $createRangeSelection();
  range.anchor.set(parent.getKey(), offset, 'element');
  range.focus.set(parent.getKey(), offset, 'element');
  $setSelection(range);
  return range;
}

/**
 * The selected nodes when the selection is a NodeSelection made up only of
 * inline decorators; otherwise an empty array.
 * @returns {object[]} the selected inline decorator nodes
 */
function $getSelectedInlines() {
  const selection = $getSelection();
  if (!$isNodeSelection(selection)) return [];
  const nodes = selection.getNodes();
  return nodes.every(isInlineDecorator) ? nodes : [];
}

/**
 * When the selection is a NodeSelection of inline decorators (an image chosen
 * by the arrow keys, or by the accessibility checker's "show issue"), turn it
 * into a caret beside them and insert the text there. Must run inside an
 * editor update.
 *
 * Lexical's NodeSelection ignores typed text, so without this the browser
 * inserts it natively wherever the DOM caret sits — the start of the
 * document — and Lexical adopts that (INV-474). The image itself is kept:
 * typing next to a selected inline image never deletes it.
 *
 * @param {string} text the text to insert
 * @param {boolean} before insert before the first selected node rather than
 *   after the last one
 * @returns {boolean} whether the text was inserted
 */
export function $insertTextBesideSelectedInline(text, before = false) {
  const nodes = $getSelectedInlines();
  if (nodes.length === 0) return false;
  $selectBeside(before ? nodes[0] : nodes[nodes.length - 1], before).insertText(text);
  return true;
}

// The selection when it is a caret between the children of an element.
function $getElementCaret() {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return null;
  const { anchor } = selection;
  const parent = anchor.getNode();
  if (anchor.type !== 'element' || !$isElementNode(parent)) return null;
  return { selection, parent, offset: anchor.offset };
}

/**
 * The selection when it is a caret between a line break and an inline
 * decorator, as after Shift+Enter in front of an image. Chromium and WebKit
 * put input there at the end of the line before the break.
 * @returns {object|null} the range selection
 */
function $getCaretAfterLineBreak() {
  const caret = $getElementCaret();
  if (!caret) return null;
  const { selection, parent, offset } = caret;
  const next = parent.getChildAtIndex(offset);
  if (!$isLineBreakNode(parent.getChildAtIndex(offset - 1))) return null;
  return next && isInlineDecorator(next) ? selection : null;
}

/**
 * The selection when it is a caret that the browser puts elsewhere: after a line
 * break and before an inline decorator, or after an inline decorator at the end
 * of a block. WebKit puts input there at the end of the text before the decorator.
 * @returns {object|null} the range selection
 */
function $getMisplacedCaret() {
  const afterBreak = $getCaretAfterLineBreak();
  if (afterBreak) return afterBreak;
  const caret = $getElementCaret();
  if (!caret || caret.offset !== caret.parent.getChildrenSize()) return null;
  const last = caret.parent.getLastChild();
  const inner = $isElementNode(last) ? last.getLastDescendant() : last;
  return inner && isInlineDecorator(inner) ? caret.selection : null;
}

/**
 * Insert the text when the caret is between a line break and an inline
 * decorator. Lexical's caret is right there and it leaves the typing to the
 * browser (#217). Must run inside an editor update.
 * @param {string} text the text to insert
 * @returns {boolean} whether the text was inserted
 */
export function $insertTextAfterLineBreak(text) {
  const selection = $getMisplacedCaret();
  selection?.insertText(text);
  return selection !== null;
}

/**
 * Insert a line break when the caret is between a line break and an inline
 * decorator. WebKit reports the range before the first break, so Lexical would
 * insert there and leave the caret where it was (#234). Must run inside an
 * editor update.
 * @returns {boolean} whether the break was inserted
 */
export function $insertLineBreakAfterLineBreak() {
  const selection = $getMisplacedCaret();
  selection?.insertLineBreak();
  return selection !== null;
}

/**
 * Insert a paragraph when the caret is between a line break and an inline
 * decorator. WebKit leaves Enter to `beforeinput` and reports the range on an
 * earlier line (#239). Must run inside an editor update.
 * @returns {boolean} whether the paragraph was inserted
 */
export function $insertParagraphAfterLineBreak() {
  const selection = $getMisplacedCaret();
  selection?.insertParagraph();
  return selection !== null;
}

/**
 * Delete the line break when the caret is between it and an inline decorator.
 * Chromium and WebKit would delete at the end of the line before it (#239).
 * Must run inside an editor update.
 * @returns {boolean} whether the break was deleted
 */
export function $deleteLineBreakBeforeCaret() {
  const selection = $getCaretAfterLineBreak();
  if (selection === null) return false;
  const parent = selection.anchor.getNode();
  const offset = selection.anchor.offset - 1;
  const before = parent.getChildAtIndex(offset - 1);
  parent.getChildAtIndex(offset).remove();
  // At the end of the text, not between the two nodes: from such a point
  // Firefox duplicates text on the next Backspace.
  if ($isTextNode(before)) {
    before.select();
  } else {
    parent.select(offset, offset);
  }
  return true;
}

// The `beforeinput` types that go to the wrong line after a line break, and
// what to do for each.
const AFTER_LINE_BREAK = {
  insertLineBreak: $insertLineBreakAfterLineBreak,
  insertParagraph: $insertParagraphAfterLineBreak,
};

// iOS sets Shift on Enter for auto-capitalisation, so it means nothing there.
const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent);

// A key press that types a character, not a shortcut or a named key.
function isTypedCharacter({ key, ctrlKey, metaKey }) {
  return !ctrlKey && !metaKey && [...key].length === 1;
}

// Turn a NodeSelection of inline decorators into a caret beside them.
function $moveCaretBesideSelectedInlines(before) {
  const nodes = $getSelectedInlines();
  if (nodes.length > 0) $selectBeside(before ? nodes[0] : nodes[nodes.length - 1], before);
}

/**
 * Delete the inline decorators of a NodeSelection and leave the caret where
 * the first one was. Must run inside an editor update.
 * @returns {boolean} whether anything was deleted
 */
export function $deleteSelectedInlines() {
  const nodes = $getSelectedInlines();
  if (nodes.length === 0) return false;
  $selectBeside(nodes[0], true);
  nodes.forEach((node) => node.remove());
  return true;
}

/**
 * The selected nodes when the selection is a NodeSelection made up only of
 * block decorators, such as horizontal rules; otherwise an empty array.
 * @returns {object[]} the selected block decorator nodes
 */
function $getSelectedRules() {
  const selection = $getSelection();
  const nodes = $isNodeSelection(selection) ? selection.getNodes() : [];
  return nodes.every((node) => $isDecoratorNode(node) && !node.isInline()) ? nodes : [];
}

/**
 * Delete the horizontal rules of a NodeSelection and put the caret at the end
 * of the block above, or at the start of the one below. Left to Lexical, Chromium
 * then deletes a second time, at the start of the document (#278). Must run
 * inside an editor update.
 * @returns {boolean} whether anything was deleted
 */
function $deleteSelectedRules() {
  const nodes = $getSelectedRules();
  if (nodes.length === 0) return false;
  const above = nodes[0].getPreviousSibling();
  const below = nodes[nodes.length - 1].getNextSibling();
  if ($isElementNode(above)) {
    above.selectEnd();
  } else if ($isElementNode(below)) {
    below.selectStart();
  } else {
    const paragraph = $createParagraphNode();
    nodes[0].insertBefore(paragraph);
    paragraph.select();
  }
  nodes.forEach((node) => node.remove());
  return true;
}

// A second click on a selected rule keeps it selected. Lexical would select
// nothing, and in Chromium the next key then acts at the start of the document.
function $keepClickedRule({ target, shiftKey }) {
  const rules = $getSelectedRules();
  const node = $getNearestNodeFromDOMNode(target);
  if (!rules.some((rule) => rule.is(node))) return false;
  // Shift and a click take one rule out of several.
  if (shiftKey && rules.length > 1) return false;
  const only = $createNodeSelection();
  only.add(node.getKey());
  $setSelection(only);
  return true;
}

const $deleteSelectedNodes = () => $deleteSelectedInlines() || $deleteSelectedRules();

/**
 * Handle typing, Enter, Backspace and Delete while inline decorators are selected.
 * @param {object} editor the Lexical editor
 * @param {{current: boolean}} leftwardRef whether the last move was ArrowLeft
 * @returns {Function} removes the listeners
 */
function registerSelectedImageKeys(editor, leftwardRef) {
  // Firefox and WebKit keep no DOM selection for a selected image, so typing
  // fires no beforeinput there. Move the caret on keydown and the browser types
  // beside the image.
  const offType = editor.registerCommand(
    KEY_DOWN_COMMAND,
    (event) => {
      // A selected rule has no caret, so Chromium puts one at the start of the
      // text as a key goes down, and Lexical takes it while Ctrl is held: a cut
      // then misses the rule (#278). Drop that caret.
      if ($getSelectedRules().length > 0) window.getSelection().removeAllRanges();
      else if (isTypedCharacter(event)) $moveCaretBesideSelectedInlines(leftwardRef.current);
      return false;
    },
    COMMAND_PRIORITY_HIGH,
  );
  // Lexical's rich-text Enter handler ignores a NodeSelection, so give it a
  // caret beside the image and let it carry on from there.
  const offEnter = editor.registerCommand(
    KEY_ENTER_COMMAND,
    () => {
      $moveCaretBesideSelectedInlines(leftwardRef.current);
      return false;
    },
    COMMAND_PRIORITY_HIGH,
  );
  const handleDelete = (remove) => (event) => {
    const deleted = remove();
    // Stops the browser deleting a second time, at its stale DOM caret.
    if (deleted) event.preventDefault();
    return deleted;
  };
  const offBackspace = editor.registerCommand(
    KEY_BACKSPACE_COMMAND,
    handleDelete(() => $deleteSelectedNodes() || $deleteLineBreakBeforeCaret()),
    COMMAND_PRIORITY_HIGH,
  );
  const offDelete = editor.registerCommand(
    KEY_DELETE_COMMAND,
    handleDelete($deleteSelectedNodes),
    COMMAND_PRIORITY_HIGH,
  );
  // Option or Ctrl with Backspace or Delete deletes a word, and Cmd deletes a
  // line. Rich text ignores both for a NodeSelection (#218).
  const offModified = [DELETE_WORD_COMMAND, DELETE_LINE_COMMAND].map((command) =>
    editor.registerCommand(command, $deleteSelectedNodes, COMMAND_PRIORITY_HIGH),
  );
  // Lexical's cut leaves no caret beside a selected rule, so what is typed next
  // lands at the start of the document (#278). Copy, then delete as above.
  const offCut = editor.registerCommand(
    CUT_COMMAND,
    (event) => {
      if ($getSelectedRules().length === 0) return false;
      editor.dispatchCommand(COPY_COMMAND, event);
      editor.update($deleteSelectedRules);
      return true;
    },
    COMMAND_PRIORITY_HIGH,
  );
  const offClick = editor.registerCommand(CLICK_COMMAND, $keepClickedRule, COMMAND_PRIORITY_HIGH);
  return () => {
    offClick();
    offCut();
    offType();
    offEnter();
    offBackspace();
    offDelete();
    offModified.forEach((off) => off());
  };
}

// While Lexical shows its own caret beside a rule, anywhere, it takes 1 off the
// offset of a caret between elements: the start of the content becomes -1, and an
// insert there replaces all of it (#413). Put the browser's offset back.
function $keepElementOffset(editor) {
  const selection = $getSelection();
  const cursor = editor.getRootElement()?.querySelector('[data-lexical-cursor]');
  if (!cursor || !$isRangeSelection(selection)) return false;
  const dom = window.getSelection();
  for (const [point, node, offset] of [
    [selection.anchor, dom.anchorNode, dom.anchorOffset],
    [selection.focus, dom.focusNode, dom.focusOffset],
  ]) {
    if (point.type !== 'element' || node !== editor.getElementByKey(point.key)) continue;
    // Behind that caret in the same element, the 1 is rightly off.
    const isBehind = [...node.childNodes].slice(0, offset).includes(cursor);
    if (!isBehind && point.offset === offset - 1) point.set(point.key, offset, 'element');
  }
  return false;
}

// Firefox ends a double click on the word before a line break after that text,
// in the paragraph, and WebKit can end a selection after a table. Lexical then
// takes the position in the paragraph for one in the text, and types or deletes
// at the wrong place.
function $endSelectionInText() {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || selection.isCollapsed()) return false;
  const end = selection.isBackward() ? selection.anchor : selection.focus;
  if (end.type !== 'element' || end.offset === 0) return false;
  const before = end.getNode().getChildAtIndex(end.offset - 1);
  // A table or another element ends with its last text.
  const text = $isElementNode(before) ? before.getLastDescendant() : before;
  if ($isTextNode(text)) end.set(text.getKey(), text.getTextContentSize(), 'text');
  return false;
}

/**
 * Put the caret behind an inline decorator that ends a block after a click there.
 * WebKit puts it at the end of the text before the decorator, and so does Firefox
 * when the decorator is in a link.
 * @param {object} editor the Lexical editor
 * @param {Element} target the element that was clicked
 * @param {{clientX: number, clientY: number}} point where it was clicked
 */
function $selectBehindLastInline(editor, target, { clientX, clientY }) {
  const block =
    target === editor.getRootElement()
      ? $getRoot().getLastChild()
      : $getNearestNodeFromDOMNode(target);
  const last = $isElementNode(block) && !block.isInline() ? block.getLastChild() : null;
  const inner = $isElementNode(last) && last.isInline() ? last.getLastDescendant() : last;
  if (!inner || !isInlineDecorator(inner)) return;
  const element = editor.getElementByKey(inner.getKey());
  const { left, right, top, bottom } = element.getBoundingClientRect();
  const rightToLeft = getComputedStyle(element).direction === 'rtl';
  const behind = rightToLeft ? clientX < left : clientX > right;
  if (clientY > bottom || (clientY >= top && behind)) $selectBeside(last, false);
}

// Keeps typing next to an inline image (a DecoratorNode such as ImageNode):
// - A click on the image puts the caret on the side that was clicked. Lexical
//   has no click handling for it, so the caret used to stay where it was —
//   often the start of the document — and the next keystroke landed there.
// - Typing while the image is selected as a node lands beside it: before it
//   when the last move was ArrowLeft, otherwise after it. Enter splits on that
//   same side.
// - Backspace and Delete remove the selected image or rule, alone or with the
//   word or line modifier. Typing while a rule is selected does nothing.
// - Typing, Shift+Enter, Enter and Backspace between a line break and the image
//   act after the break.
export function InlineDecoratorTypingPlugin() {
  const [editor] = useLexicalComposerContext();
  const leftwardRef = useRef(false);

  useEffect(() => {
    // Lexical takes the left arrow for a move backward. In text from right to
    // left it goes forward, so look on that side for an image or a rule.
    // A rule between two languages goes on in the direction that led to it.
    let arrowRightToLeft = null;
    const handleArrow = (left) => (event) => {
      const selection = $getSelection();
      const isRange = $isRangeSelection(selection);
      const node = isRange
        ? selection.focus.getNode()
        : $isNodeSelection(selection) && selection.getNodes()[0];
      if (isRange || arrowRightToLeft === null) {
        arrowRightToLeft = Boolean(node) && $isRightToLeft(node);
      }
      const rightToLeft = arrowRightToLeft;
      const backward = left !== rightToLeft;
      leftwardRef.current = backward;
      if (!rightToLeft) return false;
      if ($isNodeSelection(selection)) {
        if (backward) node.selectPrevious();
        else node.selectNext(0, 0);
      } else if ($shouldOverrideDefaultCharacterSelection(selection, backward)) {
        $moveCharacter(selection, event.shiftKey, left);
      } else {
        return false;
      }
      event.preventDefault();
      return true;
    };
    const offLeft = editor.registerCommand(
      KEY_ARROW_LEFT_COMMAND,
      handleArrow(true),
      COMMAND_PRIORITY_CRITICAL,
    );
    const offRight = editor.registerCommand(
      KEY_ARROW_RIGHT_COMMAND,
      handleArrow(false),
      COMMAND_PRIORITY_CRITICAL,
    );

    const offKeys = registerSelectedImageKeys(editor, leftwardRef);

    const handleClick = (event) => {
      const root = editor.getRootElement();
      const target = event.target instanceof Element ? event.target : null;
      const host = target ? target.closest('[data-lexical-decorator]') : null;
      if (!root || !target || !root.contains(target)) return;
      if (!host) {
        if (!event.shiftKey && window.getSelection().isCollapsed) {
          editor.update(() => $selectBehindLastInline(editor, target, event), { discrete: true });
        }
        return;
      }
      const rect = host.getBoundingClientRect();
      const left = event.clientX < rect.left + rect.width / 2;
      leftwardRef.current = false;
      editor.update(
        () => {
          const node = $getNearestNodeFromDOMNode(host);
          if (node && isInlineDecorator(node)) $selectBeside(node, left !== $isRightToLeft(node));
        },
        { discrete: true },
      );
    };

    let lastKey = '';
    let lastShift = false;

    // Give up a selected image or rule when a press starts on text, before the
    // browser places the caret. Otherwise Lexical keeps the old selection for a
    // tap or an instant click, and the caret is lost (#286).
    const handleMouseDown = ({ target, shiftKey }) => {
      lastKey = '';
      arrowRightToLeft = null;
      if (shiftKey || target.closest('[data-lexical-decorator]')) return;
      editor.update(
        () => {
          if ($isNodeSelection($getSelection())) $setSelection(null);
        },
        { discrete: true },
      );
    };

    // Capture phase, so this runs before Lexical's own beforeinput handler,
    // which returns early on a NodeSelection and lets the browser insert.
    const handleBeforeInput = (event) => {
      const { data } = event;
      // WebKit on a Mac reports Shift+Enter as a new paragraph. Lexical corrects
      // that in its own listener, which is not reached when this one handles it.
      const isShiftEnter = lastKey === 'Enter' && lastShift && !isIos();
      const inputType =
        event.inputType === 'insertParagraph' && isShiftEnter ? 'insertLineBreak' : event.inputType;
      const typed = inputType === 'insertText' && typeof data === 'string' && data !== '';
      const afterBreak = AFTER_LINE_BREAK[inputType];
      if (!typed && !afterBreak) return;
      let handled = false;
      editor.update(
        () => {
          // Typing while a rule is selected does nothing, as in Firefox and
          // WebKit. Chromium would type at the start of the document (#278).
          handled = typed
            ? $insertTextBesideSelectedInline(data, leftwardRef.current) ||
              $insertTextAfterLineBreak(data) ||
              $getSelectedRules().length > 0
            : afterBreak();
        },
        { discrete: true },
      );
      if (handled) {
        // Lexical's own listener on the same root would otherwise insert the
        // text a second time, at the stale DOM caret.
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };

    // The keys that move the caret can put it inside an image or a rule, or, past
    // a rule or a table at the edge, into the text of the host page while the
    // editor keeps the focus. Lexical drops or keeps its selection then, and
    // typing is lost. Put the caret back, ahead of Lexical's own listener.
    const offLastKey = editor.registerCommand(
      KEY_DOWN_COMMAND,
      ({ key, shiftKey }) => {
        lastKey = key;
        lastShift = shiftKey;
        return false;
      },
      COMMAND_PRIORITY_CRITICAL,
    );
    const handleSelectionChange = () => {
      const root = editor.getRootElement();
      const selection = window.getSelection();
      // The end that moves. With Shift it leaves the other one where it is.
      const { focusNode, isCollapsed } = selection;
      if (!focusNode || document.activeElement !== root) return;
      const put = (parent, offset) =>
        isCollapsed ? selection.collapse(parent, offset) : selection.extend(parent, offset);
      const forward = /^(ArrowDown|ArrowRight|End|PageDown)$/.test(lastKey);
      const moved = forward || /^(ArrowUp|ArrowLeft|Home|PageUp)$/.test(lastKey);
      // A selection made with the mouse is right as it is.
      if (!moved && !isCollapsed) return;
      if (!root.contains(focusNode)) {
        if (moved) put(root, forward ? root.childNodes.length : 0);
        return;
      }
      const element = focusNode instanceof Element ? focusNode : focusNode.parentElement;
      const host = element.closest('[data-lexical-decorator]');
      if (!host || !root.contains(host)) return;
      const index = [...host.parentNode.childNodes].indexOf(host);
      put(host.parentNode, forward ? index + 1 : index);
    };
    document.addEventListener('selectionchange', handleSelectionChange, true);

    const offRoot = editor.registerRootListener((rootElement, prevRootElement) => {
      if (prevRootElement) {
        prevRootElement.removeEventListener('beforeinput', handleBeforeInput, true);
        prevRootElement.removeEventListener('click', handleClick);
        prevRootElement.removeEventListener('mousedown', handleMouseDown);
      }
      if (rootElement) {
        rootElement.addEventListener('beforeinput', handleBeforeInput, true);
        rootElement.addEventListener('click', handleClick);
        rootElement.addEventListener('mousedown', handleMouseDown);
      }
    });

    return () => {
      offLeft();
      offRight();
      offKeys();
      offRoot();
      offLastKey();
      document.removeEventListener('selectionchange', handleSelectionChange, true);
    };
  }, [editor]);

  useEffect(
    () =>
      mergeRegister(
        // First, so that the other listeners get the offset as it is.
        editor.registerCommand(
          SELECTION_CHANGE_COMMAND,
          () => $keepElementOffset(editor),
          COMMAND_PRIORITY_CRITICAL,
        ),
        editor.registerCommand(SELECTION_CHANGE_COMMAND, $endSelectionInText, COMMAND_PRIORITY_LOW),
      ),
    [editor],
  );

  return null;
}
