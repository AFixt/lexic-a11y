// onContentChange is for edits, not for a moving caret (#268), with the real editor.
import { act, render, waitFor } from '@testing-library/react';
import { $createRangeSelection, $getRoot, $setSelection } from 'lexical';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import i18n from '../utils/i18n';

const update = (editor, change) => act(async () => editor.update(change, { discrete: true }));

const caretAt = (offset) => () => {
  const text = $getRoot().getFirstDescendant();
  const selection = $createRangeSelection();
  selection.anchor.set(text.getKey(), offset, 'text');
  selection.focus.set(text.getKey(), offset, 'text');
  $setSelection(selection);
};

it('calls for an edit and not for a moved caret', async () => {
  const onContentChange = jest.fn();
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <Editor initialValue="<p>alpha</p>" onContentChange={onContentChange} />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('alpha'));
  const editor = container.querySelector('[contenteditable="true"]').__lexicalEditor;
  onContentChange.mockClear();

  await update(editor, caretAt(1));
  await update(editor, caretAt(3));
  expect(onContentChange).not.toHaveBeenCalled();

  await update(editor, () => $getRoot().getFirstDescendant().setTextContent('beta'));
  expect(onContentChange).toHaveBeenCalledTimes(1);
  expect(onContentChange.mock.lastCall[0]).toContain('beta');
});
