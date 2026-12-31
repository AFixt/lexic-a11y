// Pasting blocks into a code block gives text and line breaks alone (#287), with
// the real editor.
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

const HTML = '<p>s</p><hr><table><tbody><tr><td>c</td></tr></tbody></table><p>e</p>';

it('puts only text and line breaks in the code block', async () => {
  const onContentChange = jest.fn();
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <Editor initialValue="<pre>dst</pre>" onContentChange={onContentChange} />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('dst'));
  const root = container.querySelector('[contenteditable="true"]');
  await act(async () => {
    root.__lexicalEditor.update(() => $getRoot().getFirstChild().selectEnd(), { discrete: true });
  });
  await act(async () => {
    fireEvent.paste(root, {
      clipboardData: {
        getData: (type) => ({ 'text/html': HTML, 'text/plain': 's\nc\ne' })[type] ?? '',
      },
    });
  });

  await waitFor(() => expect(onContentChange.mock.lastCall[0]).toContain('e</'));
  const { body } = new DOMParser().parseFromString(onContentChange.mock.lastCall[0], 'text/html');
  const code = body.querySelector('pre');
  expect(body.children).toHaveLength(1);
  expect(code.querySelectorAll('p, hr, table')).toHaveLength(0);
  expect(code.querySelectorAll('br')).toHaveLength(2);
  expect(code.textContent).toBe('dstsce');
});
