// Scope of exported table header cells (#179), with the real Lexical nodes.
import { render, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import i18n from '../utils/i18n';

async function scopes(table) {
  const onContentChange = jest.fn();
  render(
    <I18nextProvider i18n={i18n}>
      <Editor initialValue={`${table}<p>END</p>`} onContentChange={onContentChange} />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('END'));
  const { body } = new DOMParser().parseFromString(onContentChange.mock.lastCall[0], 'text/html');
  return [...body.querySelectorAll('tr')].map((row) =>
    [...row.cells].map((cell) => cell.getAttribute('scope') ?? cell.localName),
  );
}

describe('exported header cell scope', () => {
  it.each([
    [
      'a header row',
      '<tr><th>a</th><th>b</th></tr><tr><td>c</td><td>d</td></tr>',
      [
        ['col', 'col'],
        ['td', 'td'],
      ],
    ],
    [
      'a header column, its first row included',
      '<tr><th>a</th><td>b</td></tr><tr><th>c</th><td>d</td></tr>',
      [
        ['row', 'td'],
        ['row', 'td'],
      ],
    ],
    [
      'a header row and a header column',
      '<tr><th>a</th><th>b</th></tr><tr><th>c</th><td>d</td></tr>',
      [
        ['col', 'col'],
        ['row', 'td'],
      ],
    ],
    [
      'a header row and column with an empty corner cell',
      '<tr><td></td><th>b</th></tr><tr><th>c</th><td>d</td></tr>',
      [
        ['td', 'col'],
        ['row', 'td'],
      ],
    ],
    [
      'a header row that ends in an empty data cell',
      '<tr><th>a</th><th>b</th><td></td></tr><tr><td>c</td><td>d</td><td>e</td></tr>',
      [
        ['col', 'col', 'td'],
        ['td', 'td', 'td'],
      ],
    ],
    [
      'two header columns',
      '<tr><th>a</th><th>b</th><td>c</td></tr><tr><th>d</th><th>e</th><td>f</td></tr>',
      [
        ['row', 'row', 'td'],
        ['row', 'row', 'td'],
      ],
    ],
    [
      'a header column whose first cell spans two rows',
      '<tr><th rowspan="2">a</th><td>b</td></tr><tr><td>c</td></tr>',
      [['row', 'td'], ['td']],
    ],
  ])('for %s', async (_what, rows, expected) => {
    expect(await scopes(`<table><tbody>${rows}</tbody></table>`)).toEqual(expected);
  });
});
