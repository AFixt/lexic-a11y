// A host that passes an inline onContentChange is told of content, not of its own
// renders (#274), with the real editor.
import { act, render, waitFor } from '@testing-library/react';
import { $getRoot, $setSelection } from 'lexical';
import { StrictMode, useState } from 'react';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import i18n from '../utils/i18n';

const calls = [];
let host;

// The content is kept in an object: a new one on every call renders the host
// again, which used to call the editor's callback again, without end.
function Host({ format }) {
  const [form, setForm] = useState({ body: '', title: '' });
  host = { form, setForm };
  return (
    <I18nextProvider i18n={i18n}>
      <Editor
        initialValue="<p>alpha</p>"
        outputFormat={format}
        onContentChange={(body) => {
          calls.push(body);
          // A loop would otherwise never end the test.
          if (calls.length < 20) setForm((previous) => ({ ...previous, body }));
        }}
      />
    </I18nextProvider>
  );
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));

beforeEach(() => calls.splice(0));

it('calls once for the load, an edit and a new format, and not for a render', async () => {
  const { container, rerender } = render(<Host format="html" />);
  await waitFor(() => expect(host.form.body).toContain('alpha'));
  await settle();
  expect(calls).toHaveLength(1);

  await act(async () => host.setForm((previous) => ({ ...previous, title: 'x' })));
  await settle();
  expect(calls).toHaveLength(1);

  const editor = container.querySelector('[contenteditable="true"]').__lexicalEditor;
  await act(async () =>
    editor.update(
      () => {
        // No caret, so that only the text changes (#268).
        $setSelection(null);
        $getRoot().getFirstDescendant().setTextContent('beta');
      },
      { discrete: true },
    ),
  );
  await settle();
  expect(calls).toHaveLength(2);

  rerender(<Host format="markdown" />);
  await settle();
  expect(calls).toHaveLength(3);
  expect(calls[2]).toBe('beta');
});

it('comes to rest in StrictMode, with the loaded content last', async () => {
  render(
    <StrictMode>
      <Host format="html" />
    </StrictMode>,
  );
  await waitFor(() => expect(host.form.body).toContain('alpha'));
  await settle();
  expect(calls.length).toBeLessThan(5);
  // React 18 calls once with the empty editor first, as the README says (#273).
  expect(calls.at(-1)).toContain('alpha');
});
