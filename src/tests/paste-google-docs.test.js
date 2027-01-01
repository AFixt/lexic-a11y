// A paste from Google Docs keeps its formats, and does not turn bold (#335):
// from the clipboard HTML to the editor's content, with the real editor.
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { $getRoot } from 'lexical';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import i18n from '../utils/i18n';

// jsdom has no layout: Range has no client rects for the toolbar to measure.
beforeAll(() => {
  const none = { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 };
  Range.prototype.getBoundingClientRect ??= () => none;
  Range.prototype.getClientRects ??= () => [];
});

const open = async (initialValue) => {
  const onContentChange = jest.fn();
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <Editor initialValue={initialValue} onContentChange={onContentChange} />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('dst'));
  const root = container.querySelector('[contenteditable="true"]');
  await act(async () => {
    root.__lexicalEditor.update(() => $getRoot().getFirstChild().selectEnd(), { discrete: true });
  });
  return { onContentChange, root };
};

// `shift` is Ctrl+Shift+V, which pastes as plain text.
const paste = async (root, data, shift) => {
  if (shift) fireEvent.keyDown(root, { key: 'V', code: 'KeyV', ctrlKey: true, shiftKey: true });
  await act(async () => {
    fireEvent.paste(root, { clipboardData: { getData: (type) => data[type] ?? '' } });
  });
};

// As Google Docs puts it on the clipboard: all in a <b> that is not bold.
const span = (style, text) => `<span style="font-size:11pt;${style}">${text}</span>`;
const DOCS =
  '<b style="font-weight:normal" id="docs-internal-guid-1"><p dir="ltr">' +
  span('font-weight:400', 'plain ') +
  span('font-weight:700', 'heavy ') +
  span('font-style:italic', 'slant ') +
  span('text-decoration:underline', 'under ') +
  span('text-decoration:line-through', 'struck') +
  '</p></b>';

it('keeps the formats of a Google Docs paste and adds no bold', async () => {
  const { onContentChange, root } = await open('<p>dst</p>');
  await paste(root, { 'text/html': DOCS, 'text/plain': 'plain heavy slant under struck' });

  await waitFor(() => expect(onContentChange.mock.lastCall[0]).toContain('struck'));
  const { body } = new DOMParser().parseFromString(onContentChange.mock.lastCall[0], 'text/html');
  // The editor writes some formats as two tags, one inside the other.
  const textOf = (tags) => [
    ...new Set([...body.querySelectorAll(tags)].map((e) => e.textContent.trim())),
  ];
  expect(textOf('strong, b')).toEqual(['heavy']);
  expect(textOf('em, i')).toEqual(['slant']);
  expect(textOf('u, .editor-text-underline')).toContain('under');
  expect(textOf('s, strike, .editor-text-strikethrough')).toContain('struck');
});

// Web pages write bold text this way. The cleaned HTML alone looks right with a
// <b> in the <strong>, but Lexical then switches bold off again (#335).
it('keeps a bold span inside <strong> bold', async () => {
  const { onContentChange, root } = await open('<p>dst</p>');
  const html = '<p><strong><span style="font-weight:700">heavy</span></strong></p>';
  await paste(root, { 'text/html': html, 'text/plain': 'heavy' });

  await waitFor(() => expect(onContentChange.mock.lastCall[0]).toContain('heavy'));
  const { body } = new DOMParser().parseFromString(onContentChange.mock.lastCall[0], 'text/html');
  expect(body.querySelector('strong, b')?.textContent).toBe('heavy');
});
