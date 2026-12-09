// code-language.js
// Keep a code block's language, whether or not Prism can highlight it.
import Prism from 'prismjs';

const ATTRIBUTE = 'data-highlight-language';
// Language names: letters, digits and the punctuation of c++, c#, objective-c
// and asp.net. Nothing that could end an attribute value or a tag.
const LANGUAGE = /^[\w#+.-]{1,40}$/;

// `Prism.languages` is a plain object that also carries helper functions. A
// name that is one of those, or an Object method, would be read or written as
// something other than a grammar: `hasOwnProperty` would break Lexical's own
// lookup for every editor on the page.
const isLanguageName = (name) =>
  Boolean(name) &&
  LANGUAGE.test(name) &&
  !(name in Object.prototype) &&
  typeof Prism.languages[name] !== 'function';

/**
 * The language a `<pre>` names: its own attribute, else a `language-*` class on
 * its `<code>` child.
 *
 * @param {Element} pre
 * @returns {string | undefined}
 */
export function languageOf(pre) {
  const classes = pre.querySelector(':scope > code')?.classList ?? [];
  return [
    pre.getAttribute(ATTRIBUTE),
    ...[...classes].filter((n) => n.startsWith('language-')).map((n) => n.slice(9)),
  ].find(isLanguageName);
}

/**
 * Make a language name one Lexical's `CodeNode` keeps. It discards any name
 * Prism has no grammar for, so an unknown one is registered with an empty
 * grammar (its text stays plain).
 *
 * @param {string | undefined} name
 * @returns {string | undefined} the name, or undefined if it is not a language name
 */
export function registerCodeLanguage(name) {
  if (!isLanguageName(name)) return undefined;
  if (!Object.hasOwn(Prism.languages, name)) Prism.languages[name] = {};
  return name;
}

/**
 * Unwrap each `<code>` directly inside a `<pre>`. Lexical makes a multi-line
 * `<code>` a code block of its own, so left in place it nests the block inside
 * itself. Its language is read before this runs.
 *
 * @param {Element} pre
 */
function unwrapCode(pre) {
  for (const code of pre.querySelectorAll(':scope > code')) {
    code.replaceWith(...code.childNodes);
  }
}

/**
 * Prepare parsed HTML so Lexical keeps each code block's language. Lexical's
 * `CodeNode` discards any name Prism has no grammar for, so an unknown one is
 * registered with an empty grammar (its text stays plain), and the name is put
 * on the `<pre>`, which is the only place Lexical reads it. A `<code>` filling
 * the `<pre>` is unwrapped so the block does not nest (see unwrapCode).
 *
 * @param {Document} dom parsed content, changed in place
 */
export function keepCodeLanguages(dom) {
  for (const pre of dom.querySelectorAll('pre')) {
    const language = languageOf(pre);
    unwrapCode(pre);
    if (!language) {
      pre.removeAttribute(ATTRIBUTE);
      continue;
    }
    pre.setAttribute(ATTRIBUTE, registerCodeLanguage(language));
  }
}
