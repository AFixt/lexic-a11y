// The help, the placeholder and the toolbar follow the language (#264): every
// English string is swapped for one in Cyrillic letters, and no Latin word stays.
import { fireEvent, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import i18n from '../utils/i18n';

const english = i18n.getResourceBundle('en', 'translation');
// Letters only: `<kbd>` markers, `{{placeholders}}` and key names stay.
const cyrillic = (text) =>
  text
    .split(/(<kbd>.*?<\/kbd>|<\/?kbd>|\{\{.*?\}\})/)
    .map((part, index) => (index % 2 ? part : part.replace(/[a-z]/gi, 'я')))
    .join('');

beforeAll(async () => {
  const other = Object.entries(english).map(([key, value]) => [key, cyrillic(value)]);
  i18n.addResourceBundle('xx', 'translation', Object.fromEntries(other));
  await i18n.changeLanguage('xx');
});
afterAll(() => i18n.changeLanguage('en'));

// What a reader meets outside the keys: text, and the names on controls.
function latin(container) {
  const copy = container.cloneNode(true);
  copy.querySelectorAll('kbd').forEach((key) => key.remove());
  const names = [...copy.querySelectorAll('[aria-label], [title], [placeholder]')].flatMap((node) =>
    ['aria-label', 'title', 'placeholder'].map((name) => node.getAttribute(name) ?? ''),
  );
  return [copy.textContent, ...names]
    .join('\n')
    .replace(/\((?:(?:Ctrl|Cmd|⌘|Shift|Alt)\+)+[^)]*\)/g, '')
    .match(/[a-z]{2,}/gi);
}

describe('another language', () => {
  it('reaches the placeholder and the whole help', () => {
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <Editor onContentChange={() => {}} />
      </I18nextProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: cyrillic(english.showHelp) }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(latin(container)).toBeNull();
  });

  it('reaches the names of the keys', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <Editor onContentChange={() => {}} />
      </I18nextProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: cyrillic(english.showHelp) }));
    // The note about macOS holds its keys in its own text.
    const keys = [...screen.getByRole('dialog').querySelectorAll('.shortcuts-sections dt kbd')].map(
      (key) => key.textContent,
    );
    for (const name of ['Ctrl', 'Shift', 'Alt', 'Esc', 'Home', 'End']) {
      expect(keys).toContain(cyrillic(name));
      expect(keys).not.toContain(name);
    }
  });

  it('keeps the keys inside their sentence', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <Editor onContentChange={() => {}} allowedFormats={['h2', 'h3', 'bold']} />
      </I18nextProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: cyrillic(english.showHelp) }));
    const hints = screen.getByRole('dialog').querySelector('p:last-of-type');
    expect(hints.textContent).toContain(`## ${cyrillic('or')} ### ${cyrillic('for headings')}`);
    expect([...hints.querySelectorAll('kbd')].map((key) => key.textContent)).toEqual([
      '##',
      '###',
      '**bold**',
    ]);
  });
});
