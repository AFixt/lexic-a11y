// Code with an element per line stays one code block with lines (#391), and a
// wrapper in between neither moves nor joins text (#392), with the real Lexical
// nodes.
import { render, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import { parseHtml } from '../utils/html-to-nodes';
import i18n from '../utils/i18n';
import { sanitizePastedHtml } from '../utils/sanitize-html';

// What the editor saves, without the spans it wraps text in.
async function output(initialValue) {
  const onContentChange = jest.fn();
  render(
    <I18nextProvider i18n={i18n}>
      <Editor initialValue={`${initialValue}<p>END</p>`} onContentChange={onContentChange} />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('END'));
  return onContentChange.mock.lastCall[0]
    .replace(/<\/?span[^>]*>/g, '')
    .replace(/ (class|style|dir|spellcheck)="[^"]*"/g, '')
    .replace('<p>END</p>', '');
}

// The text of each code block after both import steps, `~` for a line break.
function codeText(html) {
  const dom = parseHtml(html);
  for (const br of dom.body.querySelectorAll('br')) br.replaceWith('~');
  return [...dom.body.querySelectorAll('pre')].map((pre) => pre.textContent);
}

const LINES = [
  ['a div per line', '<pre><div>line1</div><div>line2</div></pre>', 'line1~line2'],
  [
    'a div per line that ends in a break',
    '<pre><code><div><span>a</span><br></div><div><span>b</span><br></div></code></pre>',
    'a~b~',
  ],
  [
    'indentation and a blank line',
    '<pre><code><div>  a</div><div><br></div><div>b</div></code></pre>',
    '  a~~b',
  ],
  [
    'a span shown as a block per line',
    '<pre><span style="display:block">p1</span><span style="display:block">p2</span></pre>',
    'p1~p2',
  ],
  [
    'line breaks in the text between the lines',
    '<pre><div>a</div>\n<div>b</div>\n</pre>',
    'a\nb\n',
  ],
  ['real line breaks', '<pre>a\n\n  b</pre>', 'a\n\n  b'],
  ['text beside the lines', '<pre>a<div>b</div>c</pre>', 'a~b~c'],
  ['items of a list', '<pre><ol><li>a</li><li>b</li></ol></pre>', 'a~b'],
  ['lines in lines', '<pre><div><div>a</div></div><div><div>b</div></div></pre>', 'a~b'],
  ['an empty element', '<pre><div>a</div><div></div><div>b</div></pre>', 'a~b'],
];

describe('code with an element per line (#391)', () => {
  it.each(LINES)('has one line break between lines: %s, loaded', (_name, html, text) => {
    expect(codeText(html)).toEqual([text]);
  });

  it.each(LINES)('has one line break between lines: %s, pasted', (_name, html, text) => {
    expect(codeText(sanitizePastedHtml(html))).toEqual([text]);
  });

  it('is one code block with no paragraph in it', async () => {
    const saved = await output('<pre><div>line1</div><div>line2</div></pre>');
    expect(saved).not.toContain('<p>');
    expect(saved).toMatch(/^<pre>line1<br>line2<\/pre>/);
  });

  it('keeps the two lines apart in a table cell', async () => {
    const saved = await output(
      '<table><tr><td><pre><div>x</div><div>y</div></pre></td></tr></table>',
    );
    expect(saved).toContain('x<br>y');
  });
});

describe('a wrapper around a list or lines (#392)', () => {
  const words = (html) =>
    html
      .replace(/<[^>]+>/g, ' ')
      .trim()
      .split(/\s+/);

  it.each([
    ['text around a list in a div', '<ul><li><div>a<ul><li>b</li></ul>c</div></li></ul>'],
    [
      'a list in a div between paragraphs',
      '<ul><li><p>a</p><div><ul><li>b</li></ul></div><p>c</p></li></ul>',
    ],
    [
      'a list two wrappers deep',
      '<ul><li><div><section>a<ol><li>b</li></ol></section>c</div></li></ul>',
    ],
    ['a list in a custom element', '<ul><li><x-card>a<ul><li>b</li></ul>c</x-card></li></ul>'],
  ])('keeps the order: %s', async (_name, html) => {
    expect(words(await output(html))).toEqual(['a', 'b', 'c']);
  });

  it('keeps a text in front of the wrapper apart from the text in it', async () => {
    const saved = await output('<ul><li>x<div>a<ul><li>b</li></ul></div></li></ul>');
    expect(words(saved)).toEqual(['x', 'a', 'b']);
  });

  it.each([
    ['a custom element', '<x-card><div>one</div><div>two</div></x-card>'],
    ['a label', '<label><div>one</div><div>two</div></label>'],
    [
      'a custom element in a cell',
      '<table><tr><td><x-card><div>one</div><div>two</div></x-card></td></tr></table>',
    ],
  ])('keeps two blocks in %s apart', async (_name, html) => {
    const saved = await output(html);
    expect(saved).toMatch(/<p>one<\/p>.*<p>two<\/p>/);
  });
});
