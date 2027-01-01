// caret-line.js
import {
  $createParagraphNode,
  $isDecoratorNode,
  $isElementNode,
  $isRootOrShadowRoot,
} from 'lexical';

// What Lexical takes for a block that it can split.
function $isSplittable(node) {
  if (!$isElementNode(node) || node.isInline() || !node.canBeEmpty()) return false;
  const first = node.getFirstChild();
  // Text and line breaks are in a line. An element or a decorator may not be.
  return !($isElementNode(first) || $isDecoratorNode(first)) || first.isInline();
}

/**
 * Lexical splits a block on Enter and paste. Where there is none above the caret
 * it adds paragraphs without end and freezes the page: on a table cell itself,
 * beside a rule, or in an element that starts with one (#390). Put an empty
 * paragraph there for the caret.
 * @param {BaseSelection|null} selection the editor's selection
 * @returns {boolean} whether a line was added
 */
export function $addCaretLine(selection) {
  if (!selection?.anchor || !selection.isCollapsed?.()) return false;
  let node = selection.anchor.getNode();
  // Lexical adds a paragraph to the root itself. An arrow key from a selected
  // rule can leave the caret before the root's start, where Enter then replaces
  // all of the content.
  const { offset } = selection.anchor;
  if (node.getKey() === 'root' && offset >= 0) return false;
  for (let above = node; above && !$isRootOrShadowRoot(above); above = above.getParent()) {
    if ($isSplittable(above)) return false;
  }
  const line = $createParagraphNode();
  if ($isRootOrShadowRoot(node)) {
    node.splice(Math.max(offset, 0), 0, [line]);
  } else {
    while (!$isRootOrShadowRoot(node.getParent())) node = node.getParent();
    node.insertAfter(line);
  }
  line.select();
  return true;
}
