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
function languageOf(pre) {
  const classes = pre.querySelector(':scope > code')?.classList ?? [];
  return [
    pre.getAttribute(ATTRIBUTE),
    ...[...classes].filter((n) => n.startsWith('language-')).map((n) => n.slice(9)),
  ].find(isLanguageName);
}

/**
 * Prepare parsed HTML so Lexical keeps each code block's language. Lexical's
 * `CodeNode` discards any name Prism has no grammar for, so an unknown one is
 * registered with an empty grammar (its text stays plain), and the name is put
 * on the `<pre>`, which is the only place Lexical reads it.
 *
 * @param {Document} dom parsed content, changed in place
 */
export function keepCodeLanguages(dom) {
  for (const pre of dom.querySelectorAll('pre')) {
    const language = languageOf(pre);
    if (!language) {
      pre.removeAttribute(ATTRIBUTE);
      continue;
    }
    if (!Object.hasOwn(Prism.languages, language)) Prism.languages[language] = {};
    pre.setAttribute(ATTRIBUTE, language);
  }
}
