// INV-441: a pasted code block keeps its block and its language. The whole
// path with the real editor: the paste event, PastePlugin, the sanitizer,
// htmlToNodes and Lexical's CodeNode, read back from the editor's own output.
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import i18n from '../utils/i18n';

// jsdom has no layout: Range has no client rects for the toolbar to measure.
beforeAll(() => {
  Range.prototype.getBoundingClientRect ??= () => ({
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    x: 0,
    y: 0,
  });
  Range.prototype.getClientRects ??= () => [];
});

async function pasteInto(html, text) {
  const onContentChange = jest.fn();
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <Editor initialValue="<p>start</p><p><br></p>" onContentChange={onContentChange} />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('start'));
  const root = container.querySelector('[contenteditable="true"]');
  // An empty line: Lexical merges a pasted block's text into a paragraph that
  // already holds text, whatever the block type, so that is not this test.
  const emptyLine = root.querySelectorAll('p')[1];
  await act(async () => {
    root.focus();
    const range = document.createRange();
    range.setStart(emptyLine, 0);
    range.collapse(true);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await act(async () => {
    fireEvent.paste(root, {
      clipboardData: {
        getData: (type) => ({ 'text/html': html, 'text/plain': text })[type] ?? '',
        types: ['text/html', 'text/plain'],
      },
    });
  });
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('<pre'));
  return new DOMParser().parseFromString(onContentChange.mock.lastCall[0], 'text/html');
}

describe('pasting a code block (INV-441)', () => {
  it('keeps the block and a language Prism has no grammar for', async () => {
    const dom = await pasteInto(
      '<pre><code class="language-c++">int x;\nreturn x;</code></pre>',
      'int x;\nreturn x;',
    );
    const pre = dom.querySelector('pre');
    expect(pre.getAttribute('data-highlight-language')).toBe('c++');
    expect(dom.querySelectorAll('pre')).toHaveLength(1);
    expect(pre.innerHTML.replace(/<br>/g, '\n').replace(/<[^>]+>/g, '')).toBe('int x;\nreturn x;');
  });
});
