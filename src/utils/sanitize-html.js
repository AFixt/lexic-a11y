// sanitize-html.js
// Sanitize pasted HTML down to the node set the editor supports.
import { languageOf } from './code-language';
import { keepCodeLines } from './code-lines';
import { listsFromWord } from './word-lists';

// Tags kept as-is (attributes stripped, except a[href])
const ALLOWED_TAGS = new Set([
  'P',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'A',
  'BR',
  'HR',
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'STRIKE',
  'DEL',
  'CODE',
]);

// Tags removed together with their content
const DROPPED_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'META',
  'LINK',
  'TITLE',
  'HEAD',
  'IMG',
  'SVG',
  'VIDEO',
  'AUDIO',
  'CANVAS',
  'FORM',
  'INPUT',
  'BUTTON',
  'SELECT',
  'TEXTAREA',
]);

// Block-ish containers mapped to <p> so their text keeps block structure
const BLOCK_TO_PARAGRAPH = new Set([
  'DIV',
  'SECTION',
  'ARTICLE',
  'ASIDE',
  'HEADER',
  'FOOTER',
  'NAV',
  'MAIN',
  'ADDRESS',
  'FIGCAPTION',
  // Unwrapped, their words would join: description lists and table cells (#247).
  'DT',
  'DD',
  'CAPTION',
  'TD',
  'TH',
  'SUMMARY',
  'LEGEND',
  'CENTER',
  'DIALOG',
  'SEARCH',
]);

const HOLDS_BLOCK = 'p,h1,h2,h3,h4,h5,h6,ul,ol,li,blockquote,pre,hr';

const SAFE_HREF = /^(https?:|mailto:|tel:|\/|#)/i;

// Clean an element's children. Comments, processing instructions and the like
// are dropped; childNodes is live, so it is copied before mutating.
function sanitizeChildren(element, doc) {
  Array.from(element.childNodes).forEach((child) => {
    if (child.nodeType === 1) {
      sanitizeElement(child, doc);
    } else if (child.nodeType !== 3) {
      child.remove();
    }
  });
}

const isBold = (weight) => /^bold/.test(weight) || Number(weight) >= 600;

// Google Docs wraps all it copies in <b style="font-weight:normal">.
function looksPlain(element, tag) {
  const { fontWeight, fontStyle } = element.style;
  if (tag === 'B' || tag === 'STRONG') return fontWeight !== '' && !isBold(fontWeight);
  return (tag === 'I' || tag === 'EM') && fontStyle === 'normal';
}

// It marks bold words and the like with a style on a <span>. Styles are
// stripped, so put the words in the matching tag.
function keepSpanFormats(span, doc) {
  // In code such a style is the highlighting of the page it comes from.
  if (span.closest('pre')) return;
  const { fontWeight, fontStyle, textDecoration } = span.style;
  const formats = {
    // Lexical switches bold off again for a <b> inside a <strong>.
    b: isBold(fontWeight) && !span.closest('strong'),
    i: fontStyle === 'italic',
    // A link is underlined anyway.
    u: textDecoration.includes('underline') && !span.closest('a'),
    s: textDecoration.includes('line-through'),
  };
  for (const tag of Object.keys(formats).filter((name) => formats[name])) {
    const format = doc.createElement(tag);
    format.append(...span.childNodes);
    span.append(format);
  }
}

function sanitizeElement(element, doc) {
  // Uppercase so foreign-content elements (SVG/MathML) — whose tagName preserves
  // case, e.g. 'svg' — still match the uppercase tag sets below.
  const tag = element.tagName.toUpperCase();

  // A code block keeps its language (INV-441). Read it before the children are
  // cleaned, because a <code> child's language- class is one of its sources.
  if (tag === 'PRE') {
    const language = languageOf(element);
    sanitizeChildren(element, doc);
    Array.from(element.attributes).forEach((attr) => element.removeAttribute(attr.name));
    if (language) element.setAttribute('data-highlight-language', language);
    return;
  }

  sanitizeChildren(element, doc);

  // Lexical's CodeNode.importDOM turns any multi-line <code> into a code
  // block. Outside a <pre> that would split the surrounding paragraph and
  // leave the text after it outside any block, so only single-line inline
  // code is kept; a line break unwraps it to plain text. Inside a <pre> the
  // language was already read, and keepCodeLanguages unwraps it either way.
  if (tag === 'CODE' && hasLineBreak(element)) {
    unwrap(element);
    return;
  }

  if (DROPPED_TAGS.has(tag)) {
    element.remove();
    return;
  }

  if (ALLOWED_TAGS.has(tag) && !looksPlain(element, tag)) {
    // Strip every attribute; keep only a safe href on links, and a list's first number
    const href = tag === 'A' ? element.getAttribute('href') : null;
    const start = tag === 'OL' ? element.start : 1;
    Array.from(element.attributes).forEach((attr) => element.removeAttribute(attr.name));
    if (start !== 1) element.start = start;
    if (tag === 'A') {
      if (href && SAFE_HREF.test(href.trim())) {
        element.setAttribute('href', href.trim());
      } else {
        // Unsafe or missing href: keep the text, drop the link
        unwrap(element);
      }
    }
    return;
  }

  if (BLOCK_TO_PARAGRAPH.has(tag)) {
    // A paragraph cannot hold a block: wrap only the runs of text beside one.
    let p = null;
    Array.from(element.childNodes).forEach((child) => {
      if (
        child.nodeType === 1 &&
        (child.matches(HOLDS_BLOCK) || child.querySelector(HOLDS_BLOCK))
      ) {
        p = null;
        return;
      }
      if (!p) {
        if (child.nodeType === 3 && child.data.trim() === '') return;
        p = doc.createElement('p');
        child.before(p);
      }
      p.appendChild(child);
    });
    unwrap(element);
    return;
  }

  // Anything else (span, font, o:p, table fragments…): unwrap, keep children
  if (tag === 'SPAN') keepSpanFormats(element, doc);
  unwrap(element);
}

function hasLineBreak(element) {
  return /[\r\n]/.test(element.textContent) || element.querySelector('br') !== null;
}

function unwrap(element) {
  const parent = element.parentNode;
  if (!parent) return;
  while (element.firstChild) {
    parent.insertBefore(element.firstChild, element);
  }
  element.remove();
}

/**
 * Sanitize an HTML string pasted into the editor.
 *
 * Normalizes content to the editor's supported tags, strips inline styles,
 * classes, ids, event handlers and unsafe URLs, removes scripts/embeds/images,
 * and converts generic block containers to paragraphs.
 *
 * @param {string} html raw clipboard HTML
 * @returns {string} sanitized HTML
 */
export function sanitizePastedHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  listsFromWord(doc);
  keepCodeLines(doc);
  Array.from(doc.body.childNodes).forEach((child) => {
    if (child.nodeType === 1) {
      sanitizeElement(child, doc);
    } else if (child.nodeType !== 3) {
      child.remove();
    }
  });
  return doc.body.innerHTML;
}
