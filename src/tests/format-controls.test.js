// The opt-in colour, alignment and indent controls, with real Lexical nodes.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { $getRoot } from 'lexical';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import { contrastRatio, HIGHLIGHT_COLOURS, TEXT_COLOURS, toHex } from '../utils/colours';
import i18n from '../utils/i18n';

const ALL = ['textColor', 'highlightColor', 'align', 'indent'];

async function mount(props, initialValue = '<p>word</p>') {
  const onContentChange = jest.fn();
  const view = render(
    <I18nextProvider i18n={i18n}>
      <Editor initialValue={initialValue} onContentChange={onContentChange} {...props} />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('word'));
  const editor = view.container.querySelector('[contenteditable="true"]').__lexicalEditor;
  await act(async () => editor.update(() => $getRoot().getFirstDescendant().select(0, 4)));
  return () => onContentChange.mock.lastCall[0];
}

const choose = (name, value) =>
  act(async () => fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } }));
const press = (name) => act(async () => fireEvent.click(screen.getByRole('button', { name })));

describe('format controls', () => {
  it.each([{}, { keepFormatting: true }])('are absent unless named (%o)', async (props) => {
    await mount(props);
    expect(screen.queryByRole('group', { name: 'Colour and layout' })).toBeNull();
  });

  it('colours and highlights the selection, then takes it off', async () => {
    const output = await mount({ allowedFormats: ALL });
    await choose('Text colour', '#bf2600');
    await choose('Highlight', '#fff0b3');
    expect(output()).toMatch(/color: (#bf2600|rgb\(191, 38, 0\))/);
    expect(output()).toMatch(/background-color:/);
    await choose('Text colour', '');
    await choose('Highlight', '');
    expect(output()).not.toMatch(/color:/);
  });

  it('aligns a paragraph, with no justify choice', async () => {
    const output = await mount({ allowedFormats: ALL });
    const values = [...screen.getByRole('combobox', { name: 'Alignment' }).options];
    expect(values.map((option) => option.value)).toEqual(['', 'center', 'end']);
    await choose('Alignment', 'center');
    expect(output()).toContain('text-align: center');
  });

  it('indents up to six levels, announcing each', async () => {
    const output = await mount({ allowedFormats: ALL });
    for (let i = 0; i < 8; i += 1) await press('Increase indent');
    expect(screen.getByText('Indent level 6')).toHaveAttribute('role', 'status');
    expect(output()).toContain('padding-inline-start: 240px');
    await press('Decrease indent');
    expect(screen.getByText('Indent level 5')).toBeInTheDocument();
  });

  it('aligns paragraphs only, leaving a quote in the selection alone', async () => {
    const output = await mount({ allowedFormats: ALL }, '<p>word</p><blockquote>q</blockquote>');
    const editor = screen.getByRole('textbox').__lexicalEditor;
    await act(async () => editor.update(() => $getRoot().select()));
    await act(async () =>
      editor.update(() => {
        const root = $getRoot();
        const selection = root.getFirstDescendant().select(0, 0);
        selection.focus.set(root.getLastDescendant().getKey(), 1, 'text');
      }),
    );
    await choose('Alignment', 'end');
    expect(output()).toMatch(/<p style="text-align: end;">/);
    expect(output()).not.toMatch(/<blockquote[^>]*style/);
  });

  it('counts opacity in the contrast', () => {
    expect(contrastRatio('rgba(0, 0, 0, 0.1)', '')).toBeLessThan(1.5);
    expect(toHex('rgba(0, 0, 0, 0.5)')).toBe('rgba(0, 0, 0, 0.5)');
  });

  it('steps a seeded in-between indent to a whole level', async () => {
    await mount({ allowedFormats: ALL }, '<p style="padding-inline-start: 50px">word</p>');
    await press('Increase indent');
    expect(screen.getByText('Indent level 2')).toBeInTheDocument();
  });

  it('shows a seeded start alignment as Start', async () => {
    await mount({ allowedFormats: ALL }, '<p style="text-align: start">word</p>');
    expect(screen.getByRole('combobox', { name: 'Alignment' })).toHaveValue('');
    expect(screen.queryByRole('option', { name: /Custom \(start\)/ })).toBeNull();
  });

  it('does not indent a heading, or say that it did', async () => {
    const output = await mount({ allowedFormats: ALL }, '<h2>word</h2>');
    const before = output();
    await press('Increase indent');
    expect(output()).toBe(before);
    expect(screen.queryByText(/Indent level/)).toBeNull();
  });

  it.each([
    [['indent'], 'Indent applies to paragraphs.'],
    [['align', 'indent'], 'Alignment applies to paragraphs and headings, indent to paragraphs.'],
  ])('hints only at the controls offered (%s)', async (allowedFormats, hint) => {
    await mount({ allowedFormats }, '<h2>word</h2>');
    expect(screen.getByText(hint)).toBeInTheDocument();
  });

  it('leaves Tab alone', async () => {
    await mount({ allowedFormats: ALL });
    const box = screen.getByRole('textbox');
    expect(fireEvent.keyDown(box, { key: 'Tab', code: 'Tab' })).toBe(true);
  });

  it('warns about low contrast, and names a colour outside the palette', async () => {
    await mount({ allowedFormats: ALL }, '<p><span style="color: #eeeeee">word</span></p>');
    expect(screen.getByText(/Low contrast: 1\.2 to 1/)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Custom (#eeeeee)' })).toBeInTheDocument();
    await choose('Text colour', '#0747a6');
    expect(screen.queryByText(/Low contrast/)).toBeNull();
  });

  it('offers only colours that pass on their own', () => {
    for (const [, colour] of TEXT_COLOURS) {
      expect(contrastRatio(colour, '')).toBeGreaterThanOrEqual(4.5);
    }
    for (const [, colour] of HIGHLIGHT_COLOURS) {
      expect(contrastRatio('', colour)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('reads the colour forms the editor stores', () => {
    expect(toHex('rgb(255, 86, 48)')).toBe('#ff5630');
    expect(toHex('#FFF')).toBe('#ffffff');
    expect(contrastRatio('var(--x)', '')).toBeNull();
  });
});
