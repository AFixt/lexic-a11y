// The editor inside a host page's <form>, with real Lexical nodes: nothing the
// writer does in the editor may submit that form (#222).
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { $getRoot } from 'lexical';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import { EDITOR_FORMATS, OPT_IN_FORMATS } from '../utils/allowed-formats';
import i18n from '../utils/i18n';

// These tests type into real dialogs and took up to 5 s on a busy machine,
// which is Jest's default limit (#235).
jest.setTimeout(30000);

// jsdom has no layout; Lexical measures the selection to scroll it into view.
Range.prototype.getBoundingClientRect ??= () => ({ top: 0, bottom: 0, left: 0, right: 0 });

async function mount() {
  const onSubmit = jest.fn((event) => event.preventDefault());
  const onContentChange = jest.fn();
  const view = render(
    <I18nextProvider i18n={i18n}>
      <form onSubmit={onSubmit}>
        <Editor
          initialValue="<h1>word</h1>"
          onContentChange={onContentChange}
          allowedFormats={[...EDITOR_FORMATS, ...OPT_IN_FORMATS]}
          onImageUpload={async () => 'https://example.com/a.png'}
          accessibilityChecker={async () => []}
          showOutline
        />
        <button type="submit">Create</button>
      </form>
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('word'));
  // The outline renders after the content is reported; on a busy machine, later.
  await waitFor(() => expect(view.container.querySelector('.editor-outline-link')).not.toBeNull());

  // Every action that submitted the form, by name.
  const submitted = [];
  const run = async (name, action) => {
    await act(async () => {
      await action();
    });
    if (onSubmit.mock.calls.length > 0) submitted.push(name);
    onSubmit.mockClear();
  };
  const press = (name) => run(name, () => fireEvent.click(screen.getByRole('button', { name })));
  const editor = view.container.querySelector('[contenteditable="true"]').__lexicalEditor;
  const selectWord = () =>
    act(async () => editor.update(() => $getRoot().getFirstDescendant().select(0, 4)));
  return { ...view, submitted, run, press, selectWord };
}

describe('inside a host form', () => {
  it('is not submitted by any button', async () => {
    const { container, submitted, run, press, selectWord } = await mount();
    await run('outline heading', () =>
      fireEvent.click(container.querySelector('.editor-outline-link')),
    );
    await selectWord();

    const toolbar = [...container.querySelectorAll('.toolbar-group > button')];
    // Undo, redo, 6 text formats and clear, 6 headings, quote, link, image,
    // table, 2 lists, rule and help.
    expect(toolbar).toHaveLength(23);
    for (const button of toolbar) {
      const name = button.getAttribute('aria-label');
      await run(name, () => fireEvent.click(button));
      const overlay = container.querySelector('.link-dialog-overlay');
      if (overlay) await run(`Escape ${name}`, () => fireEvent.keyDown(overlay, { key: 'Escape' }));
    }
    await press('Close documentation');
    await press('Increase indent');
    await press('Decrease indent');
    await press('Check accessibility');

    expect(submitted).toEqual([]);
  });

  // jsdom neither submits nor opens from a select, so check the default itself.
  // macOS submits on Enter, so it is cancelled; elsewhere Enter opens the select.
  describe.each([
    ['MacIntel', false],
    ['Linux x86_64', true],
    ['Win32', true],
  ])('on %s', (platform, allowed) => {
    afterEach(() => jest.restoreAllMocks());

    it.each(['Text colour', 'Highlight', 'Alignment'])(
      `${allowed ? 'leaves' : 'cancels'} Enter on the %s select`,
      async (name) => {
        jest.spyOn(window.navigator, 'platform', 'get').mockReturnValue(platform);
        await mount();
        expect(fireEvent.keyDown(screen.getByRole('combobox', { name }), { key: 'Enter' })).toBe(
          allowed,
        );
      },
    );
  });

  it.each([
    ['Insert Link', ['URL:', 'Text:'], { 'URL:': 'https://example.com' }],
    [
      'Insert Image',
      ['Or paste an image URL:', 'Alt Text:', 'This image is decorative (no alt text needed)'],
      { 'Or paste an image URL:': 'https://example.com/a.png', 'Alt Text:': 'A' },
    ],
    ['Insert Table', ['Rows:', 'Columns:', 'Include header row'], {}],
  ])('is not submitted from the %s dialog', async (opener, fields, values) => {
    const { submitted, run, press, selectWord } = await mount();
    const user = userEvent.setup();
    await selectWord();

    await press(opener);
    for (const [label, value] of Object.entries(values)) {
      await run(`type ${label}`, () => user.type(screen.getByLabelText(label), value));
    }
    for (const label of fields) {
      await run(`Enter in ${label}`, () => user.type(screen.getByLabelText(label), '{Enter}'));
      // Enter leaves the dialog as it was.
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    }
    if (screen.queryByRole('button', { name: 'Choose image file' })) {
      await press('Choose image file');
    }
    await press('Cancel');

    await selectWord();
    await press(opener);
    for (const [label, value] of Object.entries(values)) {
      await run(`type ${label}`, () => user.type(screen.getByLabelText(label), value));
    }
    await press('Insert');
    expect(screen.queryByRole('dialog')).toBeNull();

    expect(submitted).toEqual([]);
  });

  it('is not submitted when an existing link is removed', async () => {
    const { submitted, press, selectWord } = await mount();
    await selectWord();
    await press('Insert Link');
    await act(async () =>
      fireEvent.change(screen.getByLabelText('URL:'), {
        target: { value: 'https://example.com' },
      }),
    );
    await press('Insert');
    await selectWord();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit Link' })).toBeVisible());

    await press('Edit Link');
    await press('Remove Link');

    expect(submitted).toEqual([]);
  });

  it('leaves Enter on a dialog button to that button', async () => {
    const { press } = await mount();
    const user = userEvent.setup();
    await press('Insert Table');
    // The dialog moves focus to its first field after a short delay.
    await waitFor(() => expect(screen.getByLabelText('Rows:')).toHaveFocus());
    act(() => screen.getByRole('button', { name: 'Cancel' }).focus());
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
