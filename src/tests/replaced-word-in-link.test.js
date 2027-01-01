// A spelling correction keeps the link of the word it replaces (#341), with the
// real editor.
import { act, render, waitFor } from '@testing-library/react';
import { $getRoot, CONTROLLED_TEXT_INSERTION_COMMAND } from 'lexical';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import i18n from '../utils/i18n';

// jsdom has no layout: Range has no client rects for the toolbar to measure.
beforeAll(() => {
  const none = { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 };
  Range.prototype.getBoundingClientRect ??= () => none;
  Range.prototype.getClientRects ??= () => [];
});

// Replace "teh" in the link's text with "the", as the spell checker does, and
// give back the paragraph that the host gets.
const correct = async (linkText) => {
  const onContentChange = jest.fn();
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <Editor
        initialValue={`<p>I <a href="https://example.com">${linkText}</a> cat</p>`}
        onContentChange={onContentChange}
      />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('cat'));
  const { __lexicalEditor: editor } = container.querySelector('[contenteditable="true"]');

  await act(async () => {
    editor.update(
      () => {
        const node = $getRoot().getFirstChild().getChildAtIndex(1).getFirstChild();
        const at = node.getTextContent().indexOf('teh');
        node.select(at, at + 3);
      },
      { discrete: true },
    );
  });
  await act(async () => {
    editor.dispatchCommand(CONTROLLED_TEXT_INSERTION_COMMAND, {
      inputType: 'insertReplacementText',
      dataTransfer: { getData: (type) => (type === 'text/plain' ? 'the' : '') },
      preventDefault: () => {},
    });
  });

  await waitFor(() => expect(onContentChange.mock.lastCall[0]).not.toContain('teh'));
  return new DOMParser().parseFromString(onContentChange.mock.lastCall[0], 'text/html').body;
};

it.each([
  ['all of a link', 'teh', 'the'],
  ['the first word of a link', 'teh page', 'the page'],
  ['the last word of a link', 'page teh', 'page the'],
  ['a word inside a link', 'a teh b', 'a the b'],
])('keeps the link when %s is corrected', async (_where, before, after) => {
  const body = await correct(before);

  expect(body.querySelector('a').textContent).toBe(after);
  expect(body.textContent).toBe(`I ${after} cat`);
});
