// What an address, a caption or an alternative text holds is content: saving
// must not change it, or read any of it as markup. Real Lexical nodes.
import { cleanup, render, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import i18n from '../utils/i18n';

// Quotes, and text that looks like a tag, in the places content can hold them.
const AFTER_LINK = 'one"A" data-mark="1" y';
const TAGS = '<p id="a"> <a class="b"> <colgroup></colgroup> <th data-mark="2"> <td style="c">';
const ADDRESS = 'https://x.test/?class=';

const escaped = (text) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

async function save(initialValue, props) {
  const onContentChange = jest.fn();
  render(
    <I18nextProvider i18n={i18n}>
      <Editor
        initialValue={`${initialValue}<p>END</p>`}
        onContentChange={onContentChange}
        {...props}
      />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('END'));
  const output = onContentChange.mock.lastCall[0];
  cleanup();
  return output;
}

const parse = (html) => new DOMParser().parseFromString(html, 'text/html').body;

// Every element and its attributes: what the saved HTML says beyond its text.
const attributesOf = (body) =>
  [...body.querySelectorAll('*')]
    .filter((element) => element.localName !== 'span')
    .map((element) => [
      element.localName,
      ...[...element.attributes].map(({ name, value }) => `${name}=${value}`),
    ]);

// Browsers before Chrome 138, Firefox 140 and Safari 26 write < and > in an
// attribute value as they are. jsdom escapes them, so that is undone here.
function writeAsOlderBrowsers() {
  for (const property of ['innerHTML', 'outerHTML']) {
    const { get } = Object.getOwnPropertyDescriptor(Element.prototype, property);
    jest.spyOn(Element.prototype, property, 'get').mockImplementation(function write() {
      return get
        .call(this)
        .replaceAll(/="[^"]*"/g, (value) => value.replaceAll('&lt;', '<').replaceAll('&gt;', '>'));
    });
  }
}

describe.each([
  [false, 'this browser'],
  [true, 'this browser'],
  [false, 'an older browser'],
  [true, 'an older browser'],
])('saved text (keepFormatting %s, %s)', (keepFormatting, browser) => {
  const props = { keepFormatting };

  beforeEach(() => {
    if (browser === 'an older browser') writeAsOlderBrowsers();
  });
  afterEach(() => jest.restoreAllMocks());

  it('keeps an address and the text after it in a caption', async () => {
    const saved = parse(
      await save(
        `<table><caption><a href="${ADDRESS}">${AFTER_LINK}</a> Q</caption><tbody><tr><td>c</td></tr></tbody></table>`,
        props,
      ),
    );
    const link = saved.querySelector('caption a');

    expect([...link.attributes].map(({ name }) => name)).toEqual(['href']);
    expect(link.getAttribute('href')).toBe(ADDRESS);
    expect(link.textContent).toBe(AFTER_LINK);
  });

  it('keeps an address that ends like an attribute, in a paragraph', async () => {
    const saved = parse(await save(`<p><a href="${ADDRESS}">${AFTER_LINK}</a></p>`, props));

    expect(saved.querySelector('a').getAttribute('href')).toBe(ADDRESS);
    expect(saved.querySelector('a').textContent).toBe(AFTER_LINK);
  });

  it('keeps an alternative text that looks like markup', async () => {
    const output = await save(`<img src="/x.png" alt="${escaped(TAGS)}">`, props);
    const saved = parse(output);

    expect(saved.querySelector('img').getAttribute('alt')).toBe(TAGS);
    expect([...saved.querySelector('img').attributes].map(({ name }) => name)).toEqual([
      'src',
      'alt',
    ]);
  });

  it('keeps a link address that looks like markup', async () => {
    const address = 'https://x.test/<th data-mark=2 y><colgroup></colgroup>';
    const saved = parse(await save(`<p><a href="${address}">l</a></p>`, props));
    const link = saved.querySelector('a');

    expect(link.getAttribute('href')).toBe(address);
    expect(link.hasAttribute('scope')).toBe(false);
  });

  it('says the same when its own output is loaded again', async () => {
    const first = await save(
      `<table><caption><a href="${ADDRESS}">${AFTER_LINK}</a></caption><tbody><tr><th>${escaped(ADDRESS)}</th></tr></tbody></table>` +
        `<p><a href="${ADDRESS}">${AFTER_LINK}</a></p><img src="/x.png" alt="${escaped(TAGS)}">`,
      props,
    );
    const again = await save(first.replace(/<p><span[^>]*>END<\/span><\/p>$/, ''), props);

    expect(attributesOf(parse(again))).toEqual(attributesOf(parse(first)));
    expect(parse(again).textContent).toBe(parse(first).textContent);
  });
});
