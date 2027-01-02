// clean-output.js — what is taken off Lexical's HTML before it is saved. Every
// step works on parsed elements, never by pattern over the string: an address, a
// caption or an alternative text may hold anything, and it is the author's
// content.
import { keptAttributes } from './host-formatting';
import { keptCellStyle } from './mark-host-styles';
import { markRowHeaders, nestLists } from './output-structure';

// Elements that lose their attributes, all but those `keptOn` names.
const BARE = 'h1,h2,h3,h4,h5,h6,blockquote,pre,p,ul,ol,li,code,hr,table,thead,tbody,tr';

// A code block keeps its language, which is content rather than styling. A
// list's first number is content too, so it stays with any setting (#339).
function keptOn(element, keepFormatting) {
  const { localName } = element;
  if (localName === 'pre' && element.hasAttribute('data-highlight-language')) {
    return { 'data-highlight-language': element.getAttribute('data-highlight-language') };
  }
  return keepFormatting || localName === 'ol' ? keptAttributes(element) : {};
}

function cleanBlock(element, keepFormatting) {
  const kept = keptOn(element, keepFormatting);
  for (const name of element.getAttributeNames()) element.removeAttribute(name);
  for (const [name, value] of Object.entries(kept)) element.setAttribute(name, value);
}

// A cell loses its style; with `keepFormatting`, a colour the host set stays.
function cleanCell(cell, keepFormatting) {
  const style = cell.getAttribute('style');
  if (style === null) return;
  const kept = keepFormatting ? keptCellStyle(cell.localName, style) : '';
  if (kept) cell.setAttribute('style', kept);
  else cell.removeAttribute('style');
}

// Row header cells are marked already; every other header cell heads a column.
// `scope` is written first, where hosts have had it so far.
function headColumn(cell) {
  const rest = [...cell.attributes];
  for (const attribute of rest) cell.removeAttributeNode(attribute);
  cell.setAttribute('scope', 'col');
  for (const attribute of rest) cell.setAttributeNode(attribute);
}

/**
 * Drop the theme's classes and Lexical's table sizing markup, and give the
 * header cells their scope.
 *
 * @param {string} html as Lexical generates it
 * @param {boolean} [keepFormatting] keep the formatting the host's content came with
 * @returns {string}
 */
export function cleanOutput(html, keepFormatting) {
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  for (const element of body.querySelectorAll('[class]')) element.removeAttribute('class');
  markRowHeaders(body);
  nestLists(body);
  for (const element of body.querySelectorAll('colgroup')) element.remove();
  for (const element of body.querySelectorAll(BARE)) cleanBlock(element, keepFormatting);
  for (const cell of body.querySelectorAll('td, th')) cleanCell(cell, keepFormatting);
  for (const cell of body.querySelectorAll('th:not([scope])')) headColumn(cell);
  return body.innerHTML;
}
