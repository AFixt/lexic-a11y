// code-lines.js
// Highlighters write a code block as one element per line, and the importers
// make paragraphs of those, inside the code block, or join them (#391).

const isLine = (element) =>
  element.matches('div,p,li,ol,ul') ||
  (element.localName === 'span' && element.style.display === 'block');

// The first or last text or line break in a node.
function edge(node, child) {
  if (node.nodeName === 'BR' || (node.nodeType === 3 && node.data !== '')) return node;
  const side = child === 'firstChild' ? 'nextSibling' : 'previousSibling';
  for (let inner = node[child]; inner; inner = inner[side]) {
    const leaf = edge(inner, child);
    if (leaf) return leaf;
  }
  return null;
}

// The text or line break in `pre` before or after all of `element`.
function beside(pre, element, side) {
  const child = side === 'previousSibling' ? 'lastChild' : 'firstChild';
  for (let node = element; node !== pre; node = node.parentNode) {
    for (let other = node[side]; other; other = other[side]) {
      const leaf = edge(other, child);
      if (leaf) return leaf;
    }
  }
  return null;
}

const endsLine = (leaf) => leaf.nodeName === 'BR' || leaf.data.endsWith('\n');

/**
 * Put a line break between the lines of each code block, in place of the
 * elements that made them. Call it before their styles are removed.
 * @param {Document} dom the parsed HTML
 */
export function keepCodeLines(dom) {
  // A line in a line must not add a second break beside the outer one's.
  const added = new Set();
  const lineBreak = () => {
    const br = dom.createElement('br');
    added.add(br);
    return br;
  };
  for (const pre of dom.body.querySelectorAll('pre')) {
    for (const line of [...pre.querySelectorAll('*')].filter(isLine)) {
      const before = beside(pre, line, 'previousSibling');
      if (before && !endsLine(before)) line.before(lineBreak());
      const last = edge(line, 'lastChild');
      const after = beside(pre, line, 'nextSibling');
      const ends = !last || endsLine(last) || added.has(after) || after?.data?.startsWith('\n');
      if (after && !ends) line.after(lineBreak());
      line.replaceWith(...line.childNodes);
    }
  }
}
