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
 * Record the coloured spans of the seed so that `HostStyleImport` claims them.
 *
 * @param {Document} dom parsed content
 */
export function markHostStyles(dom) {
  for (const span of dom.querySelectorAll('span[style]')) {
    const style = colours(span);
    if (style) hostStyles.set(span, style);
  }
}
