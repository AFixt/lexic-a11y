// Only the newest upload of an open image dialog changes it (#256), with the real editor.
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import i18n from '../utils/i18n';

// Each upload ends when the test says so.
const uploads = [];
const onImageUpload = () => new Promise((resolve) => uploads.push(resolve));

const openDialog = (user) => user.click(screen.getByRole('button', { name: /insert image/i }));
const choose = (user, name) =>
  user.upload(
    document.querySelector('input[type="file"]'),
    new File(['x'], name, { type: 'image/png' }),
  );
const end = (index, url) => act(async () => uploads[index](url));
const urlField = () => document.querySelector('#image-url');

async function setup() {
  uploads.length = 0;
  const user = userEvent.setup();
  render(
    <I18nextProvider i18n={i18n}>
      <Editor onImageUpload={onImageUpload} onContentChange={() => {}} />
    </I18nextProvider>,
  );
  await openDialog(user);
  return user;
}

describe('image uploads that end late', () => {
  it('a cancelled upload leaves the next dialog empty', async () => {
    const user = await setup();
    await choose(user, 'a.png');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await end(0, 'https://example.com/a.png');
    await openDialog(user);
    expect(urlField()).toHaveValue('');
    expect(screen.queryByText(/image uploaded/i)).not.toBeInTheDocument();
  });

  it('the file chosen last wins, whichever upload ends last', async () => {
    const user = await setup();
    await choose(user, 'a.png');
    await choose(user, 'b.png');
    await end(1, 'https://example.com/b.png');
    await end(0, 'https://example.com/a.png');
    expect(urlField()).toHaveValue('https://example.com/b.png');
  });

  it('a second file takes the first address away until its own is there', async () => {
    const user = await setup();
    await choose(user, 'a.png');
    await end(0, 'https://example.com/a.png');
    await choose(user, 'b.png');
    expect(urlField()).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Insert' })).toBeDisabled();
    await end(1, 'https://example.com/b.png');
    expect(urlField()).toHaveValue('https://example.com/b.png');
  });

  it('a URL typed by hand is not replaced', async () => {
    const user = await setup();
    await choose(user, 'a.png');
    fireEvent.change(urlField(), { target: { value: 'https://example.com/typed.png' } });
    await end(0, 'https://example.com/a.png');
    expect(urlField()).toHaveValue('https://example.com/typed.png');
  });

  it('the status is gone after the image is inserted', async () => {
    const user = await setup();
    await choose(user, 'a.png');
    await end(0, 'https://example.com/a.png');
    await user.type(document.querySelector('#image-alt'), 'A');
    await user.click(screen.getByRole('button', { name: 'Insert' }));
    await openDialog(user);
    expect(screen.queryByText(/image uploaded/i)).not.toBeInTheDocument();
  });
});
