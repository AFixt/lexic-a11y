// The word count and the outline see loaded content (#257), with the real editor.
import { render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import i18n from '../utils/i18n';

const show = (initialValue) =>
  render(
    <I18nextProvider i18n={i18n}>
      <Editor initialValue={initialValue} showOutline onContentChange={() => {}} />
    </I18nextProvider>,
  );

describe('loaded content', () => {
  it('is counted before the first edit', async () => {
    show('<p>one two</p>');
    expect(await screen.findByText('2 words, 7 characters')).toBeInTheDocument();
  });

  it.each([
    ['a list item', '<ul><li><h2>Deep</h2></li></ul>'],
    ['a quote', '<blockquote><h2>Deep</h2></blockquote>'],
    ['a table cell', '<table><tr><td><h2>Deep</h2></td></tr></table>'],
  ])(
    'has the heading in %s in the outline',
    async (_where, html) => {
      show(html);
      // On a busy machine the lookup takes longer than the default second (#299).
      const item = await screen.findByRole('button', { name: /Deep/ }, { timeout: 10_000 });
      expect(item).toHaveTextContent('H2 Deep');
    },
    30_000,
  );
});
