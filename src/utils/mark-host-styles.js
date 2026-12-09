// mark-host-styles.js
// The half of `keepFormatting` that works on parsed HTML alone.

export const MARK = 'data-host-style';
const PROPERTIES = ['color', 'background-color'];
// Colours as hex or rgb(); nothing that could carry a URL or another property.
const COLOUR = /^(#[\da-f]{3,8}|rgba?\([\d\s.,%]+\))$/i;

/** The colour declarations of an element, as a style string. */
function colours(element) {
  return PROPERTIES.map((name) => [name, element.style.getPropertyValue(name)])
    .filter(([, value]) => COLOUR.test(value))
    .map(([name, value]) => `${name}: ${value};`)
    .join('');
}

/**
 * Mark the coloured spans of the seed so that `HostStyleImport` claims them.
 *
 * @param {Document} dom parsed content, changed in place
 */
export function markHostStyles(dom) {
  for (const span of dom.querySelectorAll('span[style]')) {
    const style = colours(span);
    if (style) span.setAttribute(MARK, style);
  }
}
