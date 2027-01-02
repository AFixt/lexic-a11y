// html-to-nodes.js
// Convert an HTML string into Lexical nodes for a given editor.
import { $generateNodesFromDOM } from '@lexical/html';
import { $isListItemNode, $isListNode } from '@lexical/list';
import { $isTableCellNode } from '@lexical/table';
import { $createParagraphNode, $isDecoratorNode, $isElementNode, $isParagraphNode } from 'lexical';

import { keepCodeLanguages } from './code-language';
import { keepCodeLines } from './code-lines';
import { markHostStyles } from './mark-host-styles';

// Blocks Lexical has no node for: their text joins what is around it.
const PLAIN_BLOCK =
  'div,dl,dt,dd,section,article,header,footer,nav,aside,main,figure,figcaption,address,fieldset,form,details,summary,legend,center,dialog,search';
const BLOCK = `${PLAIN_BLOCK},p,h1,h2,h3,h4,h5,h6,blockquote,ul,ol`;
const INLINE = 'a,span,b,strong,i,em,u,s,code,sub,sup,mark,img';
// Inline tags that Lexical 0.12 takes for blocks, and then drops the spaces
// beside (#315). It also accepts an element whose own style says `inline`; the
// parsed document is thrown away, so the style reaches no output.
// Form fields and media have no node either, and lose the spaces the same way.
const UNKNOWN_INLINE =
  'bdi,bdo,big,button,data,dfn,font,mark,nobr,small,strike,wbr,' +
  'input,select,textarea,iframe,video,audio,object,svg,canvas,meter,progress,embed';
const HOLDS_LINES = `${BLOCK},table,pre,hr`;

// A custom element is inline here once markInline() has said so.
const isInline = (element) =>
  element.matches(`${INLINE},${UNKNOWN_INLINE}`) ||
  (element.localName.includes('-') && element.style.display === 'inline');

// The node beside `node` that shows something: not a comment or plain white space.
function neighbour(node, side) {
  let other = node[side];
  while (
    other &&
    (other.nodeType === 8 || (other.nodeType === 3 && !/[^ \t\r\n]/.test(other.data)))
  ) {
    other = other[side];
  }
  return other;
}

// A list item holds one run of text: break the line where two blocks would join.
function breakInItem(block) {
  const before = neighbour(block, 'previousSibling');
  const after = neighbour(block, 'nextSibling');
  const br = () => block.ownerDocument.createElement('br');
  if (block.matches('ul,ol')) {
    // The list moves to an item of its own, and the text around it would meet.
    // A list after it needs no break: it moves too.
    if (before && after && !/^(BR|UL|OL)$/.test(after.nodeName)) block.after(br());
    return;
  }
  const joins = (other) => other && !/^(BR|UL|OL)$/.test(other.nodeName);
  if (joins(before)) block.before(br());
  if (joins(after)) block.after(br());
}

// Does the node show something: text, an image or a rule?
const shows = (node) =>
  node.nodeType !== 8 &&
  Boolean(node.textContent.trim() || node.matches?.('img,hr') || node.querySelector?.('img,hr'));

// A list in a wrapper in an item stays inside the wrapper, and what follows it
// there moves in front of it. Cut the wrapper in two around the list (#392).
function liftLists(dom) {
  const wraps = (element) =>
    element.matches(`${PLAIN_BLOCK},p,label`) || element.localName.includes('-');
  for (const list of dom.body.querySelectorAll('li ul, li ol')) {
    while (
      wraps(list.parentElement) &&
      list.parentElement.closest('li,td,th')?.localName === 'li'
    ) {
      const wrapper = list.parentElement;
      const rest = wrapper.cloneNode(false);
      while (list.nextSibling) rest.append(list.nextSibling);
      wrapper.after(list, rest);
      for (const part of [wrapper, rest]) {
        if (!shows(part)) part.replaceWith(...part.childNodes);
      }
    }
  }
}

// Lexical moves a nested list behind the whole item it is in, and so before the
// text that followed it. That text becomes an item of its own (#320).
function splitAfterLists(dom) {
  for (const list of [...dom.body.querySelectorAll('li > ul, li > ol')].reverse()) {
    const rest = [];
    for (let node = list.nextSibling; node; node = node.nextSibling) rest.push(node);
    // A list that follows moves too, so nothing changes place.
    const text = rest.filter((node) => !/^(UL|OL)$/.test(node.nodeName));
    if (!text.some(shows)) continue;
    const item = dom.createElement('li');
    item.append(...rest);
    list.parentElement.after(item);
  }
}

// A link, bold text and the like cannot hold blocks: their words join, or
// paragraphs land inside the link. Put the element around the text of each block
// instead, so that a heading in a linked card stays a heading (#252).
const WRAPS_TEXT = 'a,b,strong,i,em,u,s,sub,sup,mark,span,font';
const HOLDS_TEXT = `${BLOCK},li,table,thead,tbody,tfoot,tr,td,th,caption,pre,hr`;
function inlineInBlocks(inline) {
  if (!inline.querySelector(HOLDS_TEXT) || inline.closest('pre')) return;
  const wrap = (parent) => {
    let run = null;
    for (const node of [...parent.childNodes]) {
      const element = node.nodeType === 1;
      if (element && (node.matches(HOLDS_TEXT) || node.querySelector(HOLDS_TEXT))) {
        run = null;
        wrap(node);
      } else if (run) {
        run.append(node);
      } else if (element || (node.nodeType === 3 && node.data.trim())) {
        run = inline.cloneNode(false);
        node.before(run);
        run.append(node);
      }
    }
  };
  wrap(inline);
  inline.replaceWith(...inline.childNodes);
}

// Elsewhere, an unknown block with only text in it becomes a paragraph.
function toParagraph(block) {
  const holdsText = block.textContent.trim() !== '' || block.querySelector('img');
  if (!holdsText || block.querySelector(`${BLOCK},li,table,pre,hr`)) return;
  const parent = block.parentElement;
  // A custom element that holds blocks is a block, and so is a label around one.
  const holds = parent.matches(`body,td,th,blockquote,label,${PLAIN_BLOCK}`);
  if (!holds && !parent.localName.includes('-')) return;
  const paragraph = block.ownerDocument.createElement('p');
  for (const attribute of block.attributes) paragraph.setAttributeNode(attribute.cloneNode());
  paragraph.append(...block.childNodes);
  block.replaceWith(paragraph);
}

// Lexical drops a space beside an image, taking the image for the end of a line.
// It keeps one in an element with `white-space: pre`.
function keepSpace(node, side) {
  const text = node[side];
  if (text?.nodeType !== 3) return;
  const edge = side === 'previousSibling' ? /[ \t\r\n]+$/ : /^[ \t\r\n]+/;
  // At the start or end of a line there is no space to keep.
  const more = text[side]?.nodeType === 1 && isInline(text[side]);
  if (!edge.test(text.data) || !(/[^ \t\r\n]/.test(text.data) || more)) return;
  text.data = text.data.replace(edge, '');
  const space = node.ownerDocument.createElement('span');
  space.style.whiteSpace = 'pre';
  space.textContent = ' ';
  if (side === 'previousSibling') node.before(space);
  else node.after(space);
}

// The unknown inline tags, and custom elements, which are inline unless they hold blocks.
function markInline(dom) {
  for (const element of dom.body.querySelectorAll('*')) {
    const custom =
      element.localName.includes('-') && !element.querySelector(`${BLOCK},li,table,pre`);
    if (custom || element.matches(UNKNOWN_INLINE)) element.style.display = 'inline';
  }
}

// Lexical puts each piece of text in a cell in a paragraph of its own, so a cell
// with one bold word becomes three lines (#319). Give each run of text one.
function wrapInline(cell) {
  let line = null;
  for (const node of [...cell.childNodes]) {
    const element = node.nodeType === 1;
    if (element && (node.matches(HOLDS_LINES) || node.querySelector(HOLDS_LINES))) {
      line = null;
    } else if (line) {
      line.append(node);
    } else if (element || (node.nodeType === 3 && node.data.trim())) {
      line = cell.ownerDocument.createElement('p');
      node.before(line);
      line.append(node);
    }
  }
}

// Keep apart what the HTML shows apart (#247).
function keepApart(dom) {
  // Only the image of a picture is kept.
  for (const picture of dom.body.querySelectorAll('picture')) {
    picture.replaceWith(...picture.querySelectorAll('img'));
  }
  markInline(dom);
  for (const inline of dom.body.querySelectorAll(WRAPS_TEXT)) inlineInBlocks(inline);
  liftLists(dom);
  splitAfterLists(dom);
  for (const cell of dom.body.querySelectorAll('td,th')) wrapInline(cell);
  for (const block of dom.body.querySelectorAll(`${BLOCK},pre`)) {
    if (block.parentElement.closest('pre')) continue;
    if (block.parentElement.closest('li,td,th')?.localName === 'li') breakInItem(block);
    else if (block.matches(PLAIN_BLOCK)) toParagraph(block);
  }
  for (const image of dom.body.querySelectorAll('img')) {
    let node = image;
    // A link around the image alone stands where the image would.
    while (isInline(node.parentElement) && node.parentElement.childNodes.length === 1) {
      node = node.parentElement;
    }
    keepSpace(node, 'previousSibling');
    keepSpace(node, 'nextSibling');
  }
}

/**
 * Parse an HTML string and prepare the document for Lexical's importer.
 *
 * Call it outside `editor.update()`: WebKit runs queued microtasks while it
 * parses markup with an image, and Lexical commits its pending state from one,
 * which freezes the update in progress (#219).
 *
 * @param {string} html HTML to parse
 * @param {boolean} [keepFormatting] also keep the host's formatting (see host-formatting.js)
 * @returns {Document}
 */
export function parseHtml(html, keepFormatting = false) {
  const dom = new DOMParser().parseFromString(html, 'text/html');
  keepCodeLines(dom);
  keepCodeLanguages(dom);
  if (keepFormatting) markHostStyles(dom);
  keepApart(dom);
  return dom;
}

const $isBlockDecorator = (node) => $isDecoratorNode(node) && !node.isInline();

// Lexical gives a cell without content no paragraph, and puts a rule in a cell
// into one. The rule gets its place, and the cell a line.
function $mendCell(cell) {
  for (const line of cell.getChildren()) {
    if (!$isParagraphNode(line) || line.isEmpty()) continue;
    if (!line.getChildren().every($isBlockDecorator)) continue;
    for (const rule of line.getChildren()) line.insertBefore(rule);
    line.remove();
  }
  if (cell.getChildren().every($isBlockDecorator)) cell.append($createParagraphNode());
}

// Mends the node and what is in it, and says whether it is left over: a list
// without items, or an item that held nothing but one. Enter in such a list, in
// an empty cell or beside a rule in a paragraph adds paragraphs without end
// (#388, #390).
function $isLeftOver(node) {
  if (!$isElementNode(node)) return false;
  const hadContent = !node.isEmpty();
  for (const child of node.getChildren()) {
    if ($isLeftOver(child)) child.remove();
  }
  if ($isTableCellNode(node)) $mendCell(node);
  return node.isEmpty() && ($isListNode(node) || (hadContent && $isListItemNode(node)));
}

/**
 * `$generateNodesFromDOM`, for a document from `parseHtml`.
 *
 * @param {import('lexical').LexicalEditor} editor active editor
 * @param {Document} dom the parsed HTML
 * @returns {import('lexical').LexicalNode[]} generated nodes
 */
export function $domToNodes(editor, dom) {
  return $generateNodesFromDOM(editor, dom).filter((node) => !$isLeftOver(node));
}

/**
 * Parse an HTML string and convert it to Lexical nodes for the given editor.
 *
 * Must be called inside an `editor.update()` (or an `editorState` init
 * function) so Lexical's `$` helpers have an active editor state. Callers that
 * accept untrusted input should sanitize the HTML before passing it in (see
 * `sanitize-html.js`). HTML that may contain an image must not be parsed here:
 * call `parseHtml` before the update starts, then `$generateNodesFromDOM`.
 *
 * @param {import('lexical').LexicalEditor} editor active editor
 * @param {string} html HTML to convert
 * @param {boolean} [keepFormatting] also keep the host's formatting (see host-formatting.js)
 * @returns {import('lexical').LexicalNode[]} generated nodes
 */
export function htmlToNodes(editor, html, keepFormatting = false) {
  return $domToNodes(editor, parseHtml(html, keepFormatting));
}
