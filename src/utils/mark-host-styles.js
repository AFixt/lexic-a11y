// mark-host-styles.js
// The half of `keepFormatting` that works on parsed HTML alone.

const PROPERTIES = ['color', 'background-color'];
// Colours as hex or rgb(); nothing that could carry a URL or another property.
const COLOUR = /^(#[\da-f]{3,8}|rgba?\([\d\s.,%]+\))$/i;
/**
 * The styles read from a seed's spans. Held here, never in the markup, so
 * content cannot name styles of its own.
 */
export const hostStyles = new WeakMap();

/** Fully transparent: invisible text is not formatting worth keeping. */
function isClear(value) {
  if (value.startsWith('#')) {
    return (
      (value.length === 5 && value.endsWith('0')) || (value.length === 9 && value.endsWith('00'))
    );
  }
  const parts = value.slice(value.indexOf('(') + 1, -1).split(',');
  return parts.length === 4 && Number.parseFloat(parts[3]) === 0;
}

/** The colour declarations of an element, as a style string. */
function colours(element) {
  return PROPERTIES.map((name) => [name, element.style.getPropertyValue(name)])
    .filter(([, value]) => COLOUR.test(value) && !isClear(value))
    .map(([name, value]) => `${name}: ${value};`)
    .join('');
}

/**
 * The editor's own output writes indent as 40px of padding per level; Lexical
 * reads it as 20px of text-indent per level.
 */
function restoreIndent(dom) {
  for (const block of dom.querySelectorAll('p[style], h1, h2, h3, h4, h5, h6')) {
    const style = block.getAttribute('style') ?? '';
    const padding = style.match(/(?:^|;)\s*padding-inline-start:\s*([\d.]+)px/)?.[1];
    if (padding) block.style.textIndent = `${Number(padding) / 2}px`;
  }
}

/**
 * Record the coloured spans of the seed so that `HostStyleImport` claims them.
 *
 * @param {Document} dom parsed content
 */
export function markHostStyles(dom) {
  restoreIndent(dom);
  for (const span of dom.querySelectorAll('span[style]')) {
    const style = colours(span);
    if (style) hostStyles.set(span, style);
  }
}

// What Lexical writes on a header cell that has no colour of its own (#f2f3f5).
const HEADER_DEFAULT = /^(#f2f3f5|rgb\(242,\s*243,\s*245\))$/i;

/**
 * The cell colour a serialized `td` or `th` style declares, when it is one the
 * host set: a plain colour, not clear, and not the header default Lexical
 * writes when a header cell has none.
 *
 * @param {string} tag `td` or `th`
 * @param {string} style the cell's serialized style attribute
 * @returns {string} the style to keep, `background-color: ...;`, or an empty string
 */
export function keptCellStyle(tag, style) {
  const value = style
    .split(';')
    .map((declaration) => declaration.trim().split(/:\s*/))
    .find(([name]) => name === 'background-color')?.[1];
  if (!value || !COLOUR.test(value) || isClear(value)) return '';
  if (tag === 'th' && HEADER_DEFAULT.test(value)) return '';
  return `background-color: ${value};`;
}
