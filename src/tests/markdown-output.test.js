// Markdown output keeps words and meaning (#253), with the real Lexical nodes.
import { render, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import i18n from '../utils/i18n';

async function markdown(html) {
  const onContentChange = jest.fn();
  render(
    <I18nextProvider i18n={i18n}>
      <Editor
        initialValue={`${html}<p>END</p>`}
        onContentChange={onContentChange}
        outputFormat="markdown"
      />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('END'));
  return onContentChange.mock.lastCall[0].replace(/\n*END$/, '');
}

const image = '<img src="/a.png" alt="Home [1]">';

describe('Markdown output', () => {
  it.each([
    [
      'each table cell by itself',
      '<table><tr><td>h1</td><td>h2</td></tr><tr><td>c1</td><td>c2</td></tr></table>',
      'h1\n\nh2\n\nc1\n\nc2',
    ],
    ['the paragraphs of a quote apart', '<blockquote><p>a</p><p>b</p></blockquote>', '> a\n>\n> b'],
    ['a quote with only text', '<blockquote>a</blockquote>', '> a'],
    ['a line break', '<p>one<br>two</p>', 'one\\\ntwo'],
    ['a heading on one line', '<h2>one<br>two</h2>', '## one two'],
    ['a code block that holds a fence', '<pre>```\n# three</pre>', '````\n```\n# three\n````'],
    ['a plain code block', '<pre>x = 1</pre>', '```\nx = 1\n```'],
    ['inline code that holds a backtick', '<p><code>a`b</code></p>', '``a`b``'],
    ['inline code that starts with one', '<p><code>`b</code></p>', '`` `b ``'],
    ['bold around such code', '<p><b><code>a`b</code></b></p>', '**``a`b``**'],
    ...[
      ['a `!` in front of it', 'Wow!<a>x</a>', 'Wow\\![x](URL)'],
      ['two of them', 'Wow!!<a>x</a>', 'Wow!\\![x](URL)'],
      ['a bold `!` in front of a bold link', '<b>Wow!<a>x</a></b>', '**Wow\\![x](URL)**'],
      ['a `!` and a space', 'Wow! <a>x</a>', 'Wow! [x](URL)'],
      ['a `\\` in front of it', 'a\\<a>x</a>', 'a\\\\[x](URL)'],
      ['a `!` that is escaped', 'a\\!<a>x</a>', 'a\\![x](URL)'],
      ['a `]` with no partner', '<a>a]b</a>', '[a\\]b](URL)'],
      ['a `[` with no partner', '<a>a[b</a>', '[a\\[b](URL)'],
      ['brackets in the wrong order', '<a>a]b[c</a>', '[a\\]b\\[c](URL)'],
      ['brackets in pairs', '<a>a [1] [2]</a>', '[a [1] [2]](URL)'],
      ['a `\\` at its end', '<a>a\\</a>', '[a\\\\](URL)'],
      ['the text of a link', '<a>[t](u)</a>', '[\\[t\\](u)](URL)'],
      ['the text of an image', '<a>![t](u)</a>', '[!\\[t\\](u)](URL)'],
      ['code with a `]`', '<a><code>a]b\\</code></a>', '[`a]b\\`](URL)'],
      ['two styles and a `]`', '<a>a]<b>b</b></a>', '[a\\]b](URL)'],
    ].map(([what, content, written]) => [
      `a link with ${what}`,
      `<p>${content.replace('<a>', '<a href="https://e.example/">')}</p>`,
      written.replace('URL', 'https://e.example/'),
    ]),
    [
      'a link that is all code, as a link',
      '<p><a href="https://example.com/"><code>ab</code></a></p>',
      '[`ab`](https://example.com/)',
    ],
    [
      'bold that italic overlaps',
      '<p><b>one <i>two</i></b><i> three</i></p>',
      '**one *two*** *three*',
    ],
    [
      'italic that bold overlaps',
      '<p><i>one <b>two</b></i><b> three</b></p>',
      '*one **two*** **three**',
    ],
    [
      'bold after a link that holds only a space',
      '<p><a href="https://example.com/"> </a><b>ab</b> cd</p>',
      '**ab** cd',
    ],
    ['italic around strikethrough', '<p><i><s>ab</s></i></p>', '~~*ab*~~'],
    ['bold that starts and ends with punctuation', '<p>say<b>"hi"</b>now</p>', 'say"**hi**"now'],
    ['punctuation that can stay bold', '<p>say <b>"hi"</b> now</p>', 'say **"hi"** now'],
    [
      "an image link by the image's alt text",
      `<p><a href="https://example.com/">${image}</a></p>`,
      '[Home \\[1\\]](https://example.com/)',
    ],
    [
      'an alt text of two lines on one',
      '<p><a href="https://example.com/"><img src="/a.png" alt="a&#10;- b"></a></p>',
      '[a - b](https://example.com/)',
    ],
    [
      'an alt text with a backtick',
      '<p><a href="https://example.com/"><img src="/a.png" alt="a ` b"></a></p>',
      '[a \\` b](https://example.com/)',
    ],
    [
      'no HTML from an alt text',
      '<p><a href="https://example.com/"><img src="/a.png" alt="&lt;img src=x&gt;"></a></p>',
      '[\\<img src=x>](https://example.com/)',
    ],
    ['the space of a link with no name', '<p>a<a href="https://example.com/"> </a>b</p>', 'a b'],
    [
      'no link when it would have no name',
      '<p>a<a href="https://example.com/"><img src="/a.png" alt=""></a></p>',
      'a',
    ],
  ])('writes %s', async (_what, html, expected) => {
    expect(await markdown(html)).toBe(expected);
  });
});
