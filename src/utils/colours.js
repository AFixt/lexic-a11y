// colours.js
// The named palette of the colour controls, and WCAG contrast.

/** Text colours, each at least 4.5:1 on white. */
export const TEXT_COLOURS = [
  ['gray', '#505f79'],
  ['blue', '#0747a6'],
  ['teal', '#00626f'],
  ['green', '#006644'],
  ['orange', '#974f0c'],
  ['red', '#bf2600'],
  ['purple', '#403294'],
];

/** Highlight colours, each at least 4.5:1 behind black text. */
export const HIGHLIGHT_COLOURS = [
  ['gray', '#dcdfe4'],
  ['teal', '#c6edfb'],
  ['lime', '#d3f1a7'],
  ['yellow', '#fff0b3'],
  ['orange', '#fedec8'],
  ['magenta', '#fdd0ec'],
  ['purple', '#dfd8fd'],
];

/**
 * @param {string} value `#rgb`, `#rrggbb` or `rgb()`/`rgba()`
 * @returns {number[] | null} red, green and blue, or null if unreadable
 */
function channels(value) {
  if (value.startsWith('#')) {
    const hex = value.slice(1);
    const long = hex.length < 6 ? [...hex].map((digit) => digit + digit).join('') : hex;
    const found = [0, 2, 4].map((at) => Number.parseInt(long.slice(at, at + 2), 16));
    return found.some(Number.isNaN) ? null : found;
  }
  if (!value.startsWith('rgb')) return null;
  const found = value
    .slice(value.indexOf('(') + 1)
    .split(',')
    .slice(0, 3)
    .map((part) => Number.parseFloat(part));
  return found.length === 3 && !found.some(Number.isNaN) ? found : null;
}

/**
 * @param {string} value a colour as the editor stores it
 * @returns {string} lower-case `#rrggbb`, or the value when unreadable
 */
export function toHex(value) {
  const found = channels(value);
  if (!found) return value;
  return `#${found.map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')}`;
}

function luminance(rgb) {
  const [r, g, b] = rgb.map((part) => {
    const share = part / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * WCAG contrast ratio of text on its background. A missing colour is black text
 * or a white page.
 *
 * @param {string} text colour, or ''
 * @param {string} background colour, or ''
 * @returns {number | null} the ratio, or null when a colour is unreadable
 */
export function contrastRatio(text, background) {
  const front = channels(text || '#000000');
  const back = channels(background || '#ffffff');
  if (!front || !back) return null;
  const [light, dark] = [luminance(front), luminance(back)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}
