// Lists are numbered in one pass (#366), with the real editor.
import { ListItemNode } from '@lexical/list';
import { render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import i18n from '../utils/i18n';

const show = (onContentChange) =>
  render(
    <I18nextProvider i18n={i18n}>
      <Editor
        initialValue="<ol><li>a</li><li>b</li><li>c</li></ol>"
        onContentChange={onContentChange}
      />
    </I18nextProvider>,
  );

describe('list numbers', () => {
  // Lexical has no public way to replace a transform. This fails if an update of
  // Lexical changes what the plugin reaches into.
  it('takes the place of the transform of Lexical', () => {
    show(() => {});
    const content = screen.getByRole('textbox', { name: 'Editor content' });
    const { transforms } = content.__lexicalEditor._nodes.get(ListItemNode.getType());

    expect([...transforms].map((transform) => transform.name)).toEqual(['$numberItem']);
  });

  it('numbers loaded content and still reports it to the host', async () => {
    const onContentChange = jest.fn();
    show(onContentChange);

    await waitFor(() =>
      expect(onContentChange).toHaveBeenLastCalledWith(expect.stringContaining('<ol>')),
    );
    const content = screen.getByRole('textbox', { name: 'Editor content' });
    const numbers = [...content.querySelectorAll('li')].map((item) => item.value);
    expect(numbers).toEqual([1, 2, 3]);
  });
});
