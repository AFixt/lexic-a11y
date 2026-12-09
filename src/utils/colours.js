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
 * @returns {number[] | null} red, green, blue and opacity, or null if unreadable
 */
function channels(value) {
  if (value.startsWith('#')) {
    const hex = value.slice(1);
    const long = hex.length < 6 ? [...hex].map((digit) => digit + digit).join('') : hex;
    const [r, g, b, a = 255] = (long.match(/../g) ?? []).map((pair) => Number.parseInt(pair, 16));
    return [r, g, b].some((part) => !Number.isFinite(part)) ? null : [r, g, b, a / 255];
  }
  if (!value.startsWith('rgb')) return null;
  const [r, g, b, a = 1] = value
    .slice(value.indexOf('(') + 1)
    .split(',')
    .map((part) => Number.parseFloat(part));
  return [r, g, b].some((part) => !Number.isFinite(part)) ? null : [r, g, b, a];
}

/** A colour as it looks over an opaque one. */
function over([r, g, b, a], under) {
  return [r, g, b].map((part, at) => part * a + under[at] * (1 - a));
}

/**
 * @param {string} value a colour as the editor stores it
 * @returns {string} lower-case `#rrggbb`, or the value when unreadable or
 *   partly transparent
 */
export function toHex(value) {
  const found = channels(value);
  if (!found || found[3] < 1) return value;
  const pairs = found.slice(0, 3).map((part) => Math.round(part).toString(16).padStart(2, '0'));
  return `#${pairs.join('')}`;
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
  const page = over(back, [255, 255, 255]);
  const [light, dark] = [luminance(over(front, page)), luminance(page)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}
