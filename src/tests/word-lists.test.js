// Lists from desktop Word arrive as lists, without the typed marks (#336).
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { $getRoot } from 'lexical';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import i18n from '../utils/i18n';
import { sanitizePastedHtml } from '../utils/sanitize-html';

// jsdom has no layout: Range has no client rects for the toolbar to measure.
beforeAll(() => {
  const none = { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 };
  Range.prototype.getBoundingClientRect ??= () => none;
  Range.prototype.getClientRects ??= () => [];
});

// As Word puts an item on the clipboard.
const item = (mark, level, text) =>
  `<p class="MsoListParagraph" style="text-indent:-18.0pt;mso-list:l0 level${level} lfo1">` +
  '<![if !supportLists]><span style="font-family:Symbol"><span style="mso-list:Ignore">' +
  `${mark}<span style="font:7.0pt 'Times New Roman'">&nbsp;&nbsp;&nbsp; </span></span></span>` +
  `<![endif]>${text}<o:p></o:p></p>\n\n`;

it('makes a bulleted list with a second level', () => {
  const html = item('·', 1, 'one') + item('o', 2, 'in') + item('·', 1, 'two');
  expect(sanitizePastedHtml(html).trim()).toBe(
    '<ul><li>one<ul><li>in</li></ul></li><li>two</li></ul>',
  );
});

it('makes a numbered list with a second level', () => {
  const html = item('1.', 1, 'one') + item('a.', 2, 'in') + item('2.', 1, 'two');
  expect(sanitizePastedHtml(html).trim()).toBe(
    '<ol><li>one<ol><li>in</li></ol></li><li>two</li></ol>',
  );
});

it.each(['1)', '(iv)', 'B.', '2.1'])('takes "%s" for a number', (mark) => {
  expect(sanitizePastedHtml(item(mark, 1, 'x')).trim()).toBe('<ol><li>x</li></ol>');
});

it.each(['·', '§', 'o', '•', '-'])('takes "%s" for a bullet', (mark) => {
  expect(sanitizePastedHtml(item(mark, 1, 'x')).trim()).toBe('<ul><li>x</li></ul>');
});

it('starts a new list when the kind of mark changes', () => {
  const html = item('·', 1, 'a') + item('1.', 1, 'b');
  expect(sanitizePastedHtml(html).trim()).toBe('<ul><li>a</li></ul><ol><li>b</li></ol>');
});

it('takes a selection that starts at the second level', () => {
  const html = item('o', 2, 'in') + item('·', 1, 'out');
  expect(sanitizePastedHtml(html).trim()).toBe('<ul><li>in</li><li>out</li></ul>');
});

const pasted = (html) => sanitizePastedHtml(html).replace(/\n/g, '');

// A text that says "see step 2" must still point at step 2.
it.each([
  [
    'items copied out of the middle of a list',
    item('3.', 1, 'c') + item('4.', 1, 'd'),
    '<ol start="3"><li>c</li><li>d</li></ol>',
  ],
  [
    'a list that a note interrupts',
    `${item('1.', 1, 'a')}<p>note</p>${item('2.', 1, 'b')}`,
    '<ol><li>a</li></ol><p>note</p><ol start="2"><li>b</li></ol>',
  ],
  [
    'two lists in a row',
    item('1.', 1, 'a') + item('2.', 1, 'b') + item('1.', 1, 'c') + item('2.', 1, 'd'),
    '<ol><li>a</li><li>b</li></ol><ol><li>c</li><li>d</li></ol>',
  ],
])('keeps the numbers of %s', (_what, html, expected) => {
  expect(pasted(html)).toBe(expected);
});

it('keeps an item on its level when the kind of mark changes', () => {
  const html = item('1.', 1, 'top') + item('·', 2, 'a') + item('a.', 2, 'b') + item('·', 2, 'c');
  expect(pasted(html)).toBe(
    '<ol><li>top<ul><li>a</li></ul><ol><li>b</li></ol><ul><li>c</li></ul></li></ol>',
  );
});

it.each(['1', 'Step 1:'])('takes "%s" for a number too', (mark) => {
  expect(pasted(item(mark, 1, 'x'))).toBe('<ol><li>x</li></ol>');
});

it('ends the list at a paragraph that is no item', () => {
  const html = `<p>before</p>${item('·', 1, 'a')}<p>between</p>${item('·', 1, 'b')}`;
  expect(sanitizePastedHtml(html).replace(/\n/g, '')).toBe(
    '<p>before</p><ul><li>a</li></ul><p>between</p><ul><li>b</li></ul>',
  );
});

it('leaves a numbered heading a heading', () => {
  const html = '<h1 style="mso-list:l0 level1 lfo1">Title</h1>';
  expect(sanitizePastedHtml(html)).toBe('<h1>Title</h1>');
});

it('pastes a Word list into the editor as a list', async () => {
  const onContentChange = jest.fn();
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <Editor initialValue="<p>dst</p>" onContentChange={onContentChange} />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('dst'));
  const root = container.querySelector('[contenteditable="true"]');
  await act(async () => {
    root.__lexicalEditor.update(() => $getRoot().getFirstChild().selectEnd(), { discrete: true });
  });

  const html = item('1.', 1, 'one') + item('a.', 2, 'in') + item('2.', 1, 'two');
  await act(async () => {
    fireEvent.paste(root, {
      clipboardData: { getData: (type) => (type === 'text/html' ? html : '') },
    });
  });

  await waitFor(() => expect(onContentChange.mock.lastCall[0]).toContain('two'));
  const { body } = new DOMParser().parseFromString(onContentChange.mock.lastCall[0], 'text/html');
  const texts = [...body.querySelectorAll('ol > li')].map((li) => li.textContent);
  expect(texts).toEqual(expect.arrayContaining(['in', 'two']));
  expect(body.querySelector('ol ol > li').textContent).toBe('in');
  expect(body.textContent).not.toMatch(/\d\.|a\./);
});
