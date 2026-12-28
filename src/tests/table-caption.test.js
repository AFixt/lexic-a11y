// A table's caption survives load, edit and save (#214), with the real nodes.
import { act, render, waitFor } from '@testing-library/react';
import { $createTextNode, $getRoot } from 'lexical';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import { buildCheckDocument } from '../utils/a11y-check-document';
import i18n from '../utils/i18n';

const ROWS = '<tbody><tr><th>Item</th><td>1</td></tr></tbody>';

async function editAndSave(table, props) {
  const onContentChange = jest.fn();
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <Editor initialValue={`${table}<p>END</p>`} onContentChange={onContentChange} {...props} />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('END'));
  const root = container.querySelector('[contenteditable]');
  await act(async () => {
    root.__lexicalEditor.update(() => $getRoot().getLastChild().append($createTextNode(' EDITED')));
  });
  await waitFor(() => expect(onContentChange.mock.lastCall[0]).toContain('EDITED'));
  const output = onContentChange.mock.lastCall[0];
  const { body } = new DOMParser().parseFromString(output, 'text/html');
  return { output, saved: body.querySelector('table'), root };
}

describe('table captions', () => {
  it.each([false, true])('are saved first in the table (keepFormatting %s)', async (keep) => {
    const { saved, root } = await editAndSave(
      `<table><caption>Prices &gt; <em>2025</em></caption>${ROWS}</table>`,
      { keepFormatting: keep },
    );

    expect(saved.firstElementChild.outerHTML).toBe('<caption>Prices &gt; <em>2025</em></caption>');
    expect(saved.querySelectorAll('tr')).toHaveLength(1);
    expect([...saved.attributes]).toHaveLength(0);
    // In the editor: named, shown by CSS, and no element that is not a row.
    const table = root.querySelector('table');
    expect(table.getAttribute('aria-label')).toBe('Prices > 2025');
    expect(table.dataset.lexicCaption).toBe('Prices > 2025');
    expect(table.querySelector('caption')).toBeNull();
    expect(buildCheckDocument(root).html).toContain('<caption>Prices &gt; 2025</caption>');
  });

  it.each([
    ['Prices<br>2025', 'Prices 2025'],
    ['<p>Prices</p><p>In dollars</p>', 'Prices In dollars'],
    ['Prices<p>In dollars</p>', 'Prices In dollars'],
    ['A<ul><li>b</li></ul>', 'A b'],
  ])('keep separate lines apart in the editor (%s)', async (caption, name) => {
    const { saved, root } = await editAndSave(
      `<table><caption>${caption}</caption>${ROWS}</table>`,
    );

    expect(root.querySelector('table').getAttribute('aria-label')).toBe(name);
    expect(saved.caption.innerHTML).toBe(caption);
  });

  it('keep the alt text of an image', async () => {
    const { saved, root } = await editAndSave(
      `<table><caption><img src="/x.png" alt="Prices"></caption>${ROWS}</table>`,
    );

    expect(saved.caption.innerHTML).toBe('Prices');
    expect(root.querySelector('table').getAttribute('aria-label')).toBe('Prices');
  });

  it('are held to the pasted-HTML allow-list', async () => {
    const { output, saved } = await editAndSave(
      `<table><caption onclick="x()"><a href="javascript:x()">bad</a> <a href="https://example.com/" onmouseover="x()">good</a><img src="x" onerror="x()"></caption>${ROWS}</table>`,
    );

    expect(saved.caption.innerHTML).toBe('bad <a href="https://example.com/">good</a>');
    expect(output).not.toMatch(/javascript:|onclick|onmouseover|onerror/);
  });

  it('leave a table with an empty caption as a plain table', async () => {
    const empty = await editAndSave(`<table><caption> </caption>${ROWS}</table>`);
    const none = await editAndSave(`<table>${ROWS}</table>`);

    expect(empty.output).toBe(none.output);
  });
});
