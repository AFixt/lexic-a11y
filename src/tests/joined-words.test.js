// Loading HTML keeps apart the words that the HTML shows apart (#247), with the
// real Lexical nodes.
import { render, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import { parseHtml } from '../utils/html-to-nodes';
import i18n from '../utils/i18n';
import { sanitizePastedHtml } from '../utils/sanitize-html';

// What the editor puts out for the given content, and a last paragraph.
async function load(initialValue) {
  const onContentChange = jest.fn();
  render(
    <I18nextProvider i18n={i18n}>
      <Editor initialValue={`${initialValue}<p>END</p>`} onContentChange={onContentChange} />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('END'));
  return onContentChange.mock.lastCall[0];
}

// The output's text, with a `|` at every line break and block end.
async function words(initialValue) {
  const html = (await load(initialValue))
    // A nested list sits inside its item, so its start ends the item's text.
    .replace(/<br>|<\/(p|li|td|th|h\d|div)>|(?=<[ou]l)/g, '|')
    .replace(/<img[^>]*>/g, '[image]')
    .replace(/<[^>]+>/g, '');
  return html.replace(/\|+/g, '|').replace(/^\||\|?END\|?$/g, '');
}

describe('joined words', () => {
  it.each([
    ['paragraphs in a list item', '<ul><li><p>one</p><p>two</p></li></ul>', 'one|two'],
    ['text around a nested list', '<ul><li>one<ul><li>in</li></ul>two</li></ul>', 'one|in|two'],
    [
      'an image after a nested list',
      '<ul><li>one<ul><li>in</li></ul><img src="/a.png" alt="x"></li></ul>',
      'one|in|[image]',
    ],
    [
      'text after two nested lists',
      '<ol><li>a<ul><li>b</li></ul>c<ul><li>d</li></ul>e</li></ol>',
      'a|b|c|d|e',
    ],
    ['a description list', '<dl><dt>Term</dt><dd>Text</dd></dl>', 'Term|Text'],
    ['a div in a div', '<div>one<div>two</div></div>', 'one|two'],
    ['divs in a cell', '<table><tr><td><div>one</div><div>two</div></td></tr></table>', 'one|two'],
    ['sibling divs', '<div>one</div>\n<div>two</div>', 'one|two'],
    ['the blocks of a linked card', '<a href="/x"><div>one</div><div>two</div></a>', 'one|two'],
    ['nested blocks in a link', '<a href="/x"><div><h3>T</h3><p>d</p></div></a>', 'T|d'],
    [
      'two linked cards',
      '<a href="/x"><div>one</div></a><a href="/y"><div>two</div></a>',
      'one|two',
    ],
    ['text beside a linked card', '<p>a<a href="/x"><div>one</div></a>b</p>', 'a|one|b'],
    ['a legend', '<fieldset><legend>L</legend>text</fieldset>', 'L|text'],
    ['a code block in a list item', '<ul><li>a<pre>c</pre>b</li></ul>', 'a|c|b'],
    ['spaces around an image', '<p>see <img src="/a.png" alt="x"> here</p>', 'see [image] here'],
    [
      'spaces around a linked image',
      '<p>see <a href="https://example.com"><img src="/a.png" alt="x"></a> here</p>',
      'see [image] here',
    ],
    [
      'a space between bold text and an image',
      '<p><b>see</b> <img src="/a.png" alt="x"></p>',
      'see [image]',
    ],
    [
      'spaces around an image in <small>',
      '<p>aa <small><img src="/a.png" alt="x"></small> bb</p>',
      'aa [image] bb',
    ],
  ])('keeps %s', async (_what, html, expected) => {
    expect(await words(html)).toBe(expected);
  });

  it.each([
    '<p>one</p>\n<p>two</p>',
    '<div><p>one</p></div>',
    '<ul><li><p>one</p></li></ul>',
    '<ul>\n<li>one</li>\n<li><p>two</p></li>\n</ul>',
    '<ul><li>one<ul><li>in</li></ul></li></ul>',
    '<pre><div>one</div>two</pre>',
  ])('adds no line break to %j', (html) => {
    expect(parseHtml(html).body.querySelector('br')).toBeNull();
  });
});

it('adds no empty line between two lists in one item', () => {
  const html = '<ul><li>a<ul><li>b</li></ul><ol><li>c</li></ol></li></ul>';
  expect(parseHtml(html).body.querySelector('br')).toBeNull();
});

it('takes an attribute name that setAttribute refuses', () => {
  expect(() => parseHtml('<div @click="x">one</div>')).not.toThrow();
});

it.each([
  '<details><summary>S</summary>text</details>',
  '<fieldset><legend>L</legend>x</fieldset>',
])('keeps %s apart when pasted', (html) => {
  const body = parseHtml(sanitizePastedHtml(html)).body;
  expect(body.firstElementChild.textContent).toHaveLength(1);
});

it('puts no paragraph inside a pasted link', () => {
  const html = '<a href="/x"><div>one</div><div>two</div></a>';
  const dom = parseHtml(sanitizePastedHtml(html));
  expect(dom.body.querySelector('a p, a div')).toBeNull();
  expect([...dom.body.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['one', 'two']);
});

// Headings are how screen reader users find their way (#252).
it.each(['h2', 'blockquote'])('keeps a <%s> in a linked card', async (tag) => {
  const html = await load(`<a href="https://example.com"><${tag}>head</${tag}><p>para</p></a>`);
  const dom = new DOMParser().parseFromString(html, 'text/html');
  expect(dom.querySelector(`${tag} a`)?.textContent).toBe('head');
});

// Lexical takes these inline tags for blocks, and drops the spaces beside (#315).
it.each([
  'bdi',
  'bdo',
  'big',
  'button',
  'data',
  'dfn',
  'font',
  'mark',
  'nobr',
  'small',
  'strike',
  'wbr',
  'custom-tag',
])('keeps the spaces around <%s>', async (tag) => {
  expect(await words(`<p>aa <${tag}>bb</${tag}> cc</p>`)).toBe('aa bb cc');
});

// Lexical split a cell at every formatted piece (#319).
it.each([
  ['a bold word', 'aa <b>bb</b> cc', 'aa bb cc'],
  ['a link', 'aa <a href="https://example.com">bb</a> cc', 'aa bb cc'],
  ['a small word', 'aa <small>bb</small> cc', 'aa bb cc'],
  ['an image', 'aa <img src="/a.png" alt="x"> bb', 'aa [image] bb'],
  ['a line break', 'aa<br>bb', 'aa|bb'],
])('keeps a cell with %s together', async (_what, cell, expected) => {
  expect(await words(`<table><tbody><tr><td>${cell}</td></tr></tbody></table>`)).toBe(expected);
});

it('gives a cell with a line break one paragraph', () => {
  const dom = parseHtml('<table><tr><td>aa<br>bb</td></tr></table>');
  expect(dom.body.querySelectorAll('td > p')).toHaveLength(1);
});

it('keeps a rule after a nested list behind it', () => {
  const list = parseHtml('<ul><li>one<ul><li>in</li></ul><hr></li></ul>').body.firstElementChild;
  expect(list.children).toHaveLength(2);
  expect(list.lastElementChild.querySelector('hr')).not.toBeNull();
});

// Nothing of these reaches the editor, but the words around them stay apart (#252).
it.each(['input', 'select', 'textarea', 'iframe', 'video', 'audio', 'object', 'svg', 'canvas'])(
  'keeps the spaces around <%s>',
  async (tag) => {
    const element = tag === 'input' ? '<input>' : `<${tag}></${tag}>`;
    expect((await words(`<p>aa ${element} bb</p>`)).split(' ').filter(Boolean)).toEqual([
      'aa',
      'bb',
    ]);
  },
);

it('keeps centred lines apart', async () => {
  expect(await words('<center>aa</center><center>bb</center>')).toBe('aa|bb');
});

// The paste cleaner has its own list of blocks (#252).
it.each(['center', 'dialog', 'search'])('keeps pasted <%s> blocks apart', async (tag) => {
  const html = sanitizePastedHtml(`<${tag}>aa</${tag}><${tag}>bb</${tag}>`);
  expect(await words(html)).toBe('aa|bb');
});

// Bold text and the like hold blocks no better than a link does (#252).
it.each(['b', 'strong', 'em', 'u', 'span', 'font'])(
  'keeps the blocks in <%s> apart',
  async (tag) => {
    expect(await words(`<${tag}><div>one</div><div>two</div></${tag}>`)).toBe('one|two');
  },
);

it.each(['<embed>', '<picture><source srcset="/a.webp"></picture>'])(
  'keeps the spaces around %s',
  async (element) => {
    expect((await words(`<p>aa ${element} bb</p>`)).split(' ').filter(Boolean)).toEqual([
      'aa',
      'bb',
    ]);
  },
);

// Fails if the lists are split before the bold text around them is (#320, #252).
it('keeps the text after a list inside bold text behind the list', () => {
  const html = '<ul><li>one<b><ul><li>in</li></ul>after</b></li></ul>';
  const list = parseHtml(html).body.firstElementChild;
  expect(list.lastElementChild.textContent).toBe('after');
});
