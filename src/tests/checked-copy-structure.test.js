// The copy sent to the accessibility checker has the structure of the saved HTML
// (#280), with the real editor.
import { act, render, waitFor } from '@testing-library/react';
import { $createTextNode, $getRoot } from 'lexical';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import { buildCheckDocument, parseCheckDocument } from '../utils/a11y-check-document';
import i18n from '../utils/i18n';

const CONTENT = [
  '<table><tbody><tr><th>Name</th><th>Sales</th></tr><tr><th>North</th><td>12</td></tr></tbody></table>',
  '<ul><li>one<ul><li>two<ul><li>three</li></ul></li></ul></li><li>four</li></ul>',
  '<pre data-highlight-language="javascript">let a = 1;</pre>',
  '<p>with <code>inline</code> code</p>',
  '<p>END</p>',
].join('');

const STRUCTURE = 'table, th, td, ul, ol, li, pre, code';

// Each element as its path below the content, with a header cell's scope.
const outline = (container) =>
  [...container.querySelectorAll(STRUCTURE)].map((element) => {
    const path = [];
    for (let node = element; node !== container; node = node.parentElement) {
      if (node.localName !== 'tbody') path.unshift(node.localName);
    }
    const scope = element.getAttribute('scope');
    return path.join(' > ') + (scope ? ` [${scope}]` : '');
  });

it('header cells, nested lists and code blocks are the same in both', async () => {
  const onContentChange = jest.fn();
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <Editor initialValue={CONTENT} onContentChange={onContentChange} />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('END'));
  const root = container.querySelector('[contenteditable]');
  await act(async () => {
    root.__lexicalEditor.update(() => $getRoot().getLastChild().append($createTextNode(' EDITED')));
  });
  await waitFor(() => expect(onContentChange.mock.lastCall[0]).toContain('EDITED'));

  const saved = new DOMParser().parseFromString(onContentChange.mock.lastCall[0], 'text/html');
  const { html, elements } = buildCheckDocument(root);
  const sent = parseCheckDocument(html);

  expect(outline(sent.querySelector('main'))).toEqual(outline(saved.body));
  expect(outline(saved.body)).toEqual(expect.arrayContaining(['pre', 'table > tr > th [row]']));
  // A finding still leads to the element the author sees.
  const pre = sent.querySelector('pre');
  expect(elements[Number(pre.dataset.lexicA11yRef)]).toBe(
    root.querySelector('code.editor-code-block'),
  );
  const inner = sent.querySelector('li > ul');
  expect(elements[Number(inner.dataset.lexicA11yRef)].localName).toBe('ul');
});
