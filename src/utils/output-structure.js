// output-structure.js — how the saved HTML differs in structure from the editing
// view. Shared with the copy sent to the accessibility checker (#280).

/**
 * A header cell beside data cells heads its row. In the first row it heads its
 * column when any header cell there has a data cell directly below it.
 *
 * @param {HTMLTableCellElement} cell a <th>
 * @returns {boolean} whether the cell heads its row
 */
function isRowHeader(cell) {
  const row = cell.parentElement;
  if (!row.querySelector(':scope > td')) return false;
  const [first, second] = cell.closest('table').rows;
  if (row !== first) return true;
  // A cell that spans rows has itself below it.
  return ![...row.cells].some(
    ({ localName, rowSpan, cellIndex }) =>
      localName === 'th' && rowSpan === 1 && second?.cells.item(cellIndex)?.localName === 'td',
  );
}

/**
 * Lexical puts a nested list in a list item of its own, which assistive
 * technology announces as one more item, with no text, and unrelated to the item
 * above. Move such a list into that item. It stays where it is when there is no
 * item above, or one with no content of its own.
 *
 * @param {HTMLElement} body parsed content
 */
export function nestLists(body) {
  const onlyLists = (item) =>
    [...item.childNodes].every(({ nodeName }) => /^[OU]L$/.test(nodeName));
  for (const item of body.querySelectorAll('li')) {
    const above = item.previousElementSibling;
    if (above && !onlyLists(above) && item.hasChildNodes() && onlyLists(item)) {
      above.append(...item.childNodes);
      item.remove();
    }
  }
}

/**
 * Give each cell that heads its row `scope="row"`.
 *
 * @param {HTMLElement} body parsed content
 */
export function markRowHeaders(body) {
  for (const cell of body.querySelectorAll('th:not([scope])')) {
    if (isRowHeader(cell)) cell.setAttribute('scope', 'row');
  }
}
