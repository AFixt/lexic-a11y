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

async function pasteInto(html, text, until = '<pre') {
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
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain(until));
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

// Review of #190 (Major): Lexical's CodeNode.importDOM makes any multi-line
// <code> a code block. Outside a <pre>, that split the paragraph and left the
// trailing text in a bare <span> outside any block.
describe('pasting inline code (review of #190)', () => {
  const blocks = (dom) => Array.from(dom.body.children).map((el) => el.tagName);

  it.each([
    ['a newline', '<p>Run <code>npm\ninstall</code> now</p>', 'Run npm\ninstall now'],
    ['a <br>', '<div>Run <code>a<br>b</code> now</div>', 'Run a\nb now'],
  ])('keeps a <code> holding %s inside its paragraph', async (_, html, text) => {
    const dom = await pasteInto(html, text, ' now');
    expect(dom.querySelector('pre')).toBeNull();
    expect(dom.querySelector('span:not(p span)')).toBeNull();
    expect(blocks(dom).every((tag) => tag === 'P')).toBe(true);
    expect(dom.body.textContent).toContain('Run ');
    expect(dom.body.textContent).toContain(' now');
  });

  it('keeps single-line inline code as inline code', async () => {
    const dom = await pasteInto('<p>Use <code>foo()</code> now</p>', 'Use foo() now', ' now');
    expect(dom.querySelector('pre')).toBeNull();
    expect(dom.querySelector('p code')?.textContent).toBe('foo()');
  });
});
