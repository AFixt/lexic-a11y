// The whole path with the real Lexical nodes: seed HTML, then read the output.
import { render, waitFor } from '@testing-library/react';
import Prism from 'prismjs';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import i18n from '../utils/i18n';

async function roundTrip(initialValue) {
  const onContentChange = jest.fn();
  render(
    <I18nextProvider i18n={i18n}>
      <Editor initialValue={initialValue} onContentChange={onContentChange} />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('<pre'));
  return new DOMParser().parseFromString(onContentChange.mock.lastCall[0], 'text/html');
}

const languageIn = (dom) => dom.querySelector('pre').getAttribute('data-highlight-language');

describe("a code block's language", () => {
  it.each(['javascript', 'c++', 'c#', 'objective-c', 'bash', 'json'])(
    'survives a seed and output: %s',
    async (language) => {
      const dom = await roundTrip(`<pre data-highlight-language="${language}">x = 1</pre>`);
      expect(languageIn(dom)).toBe(language);
      expect(dom.querySelector('pre').textContent).toBe('x = 1');
    },
  );

  it('is one block when a multi-line <code> fills the <pre> (INV-441)', async () => {
    // Lexical makes a multi-line <code> a code block of its own, so without
    // unwrapping it the block nests inside itself.
    const dom = await roundTrip('<pre><code class="language-c++">int x;\nreturn x;</code></pre>');
    expect(dom.querySelectorAll('pre')).toHaveLength(1);
    expect(languageIn(dom)).toBe('c++');
    expect(
      dom
        .querySelector('pre')
        .innerHTML.replace(/<br>/g, '\n')
        .replace(/<[^>]+>/g, ''),
    ).toBe('int x;\nreturn x;');
  });

  it('is read from a language- class on <code>', async () => {
    const dom = await roundTrip('<pre><code class="hl language-ruby">x</code></pre>');
    expect(languageIn(dom)).toBe('ruby');
  });

  it('is not invented for a block that names none', async () => {
    const dom = await roundTrip('<pre>x</pre>');
    expect(languageIn(dom)).toBeNull();
    expect(dom.querySelector('pre').attributes).toHaveLength(0);
  });

  it.each([
    '__proto__',
    'hasOwnProperty',
    'constructor',
    'toString',
    'extend',
    'insertBefore',
    'DFS',
    'a b',
    'x"><img src=y',
    'a'.repeat(41),
  ])('is dropped when it is not a language name: %s', async (name) => {
    const attribute = name.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
    const dom = await roundTrip(`<pre data-highlight-language="${attribute}">x</pre>`);
    expect(languageIn(dom)).toBeNull();
    expect(dom.querySelector('img')).toBeNull();
    // Nothing was written to, or re-parented, Prism's shared map.
    expect(Object.getPrototypeOf(Prism.languages)).toBe(Object.prototype);
    // A later editor on the same page still works.
    const next = await roundTrip('<pre data-highlight-language="javascript">y</pre>');
    expect(languageIn(next)).toBe('javascript');
  });
});
