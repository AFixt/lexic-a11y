// A nested list in the HTML output sits inside the item it belongs to (#248),
// with the real Lexical nodes.
import { render, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import i18n from '../utils/i18n';

async function output(initialValue) {
  const onContentChange = jest.fn();
  render(
    <I18nextProvider i18n={i18n}>
      <Editor initialValue={initialValue} onContentChange={onContentChange} />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('END'));
  return onContentChange.mock.lastCall[0].replace(/<\/?span[^>]*>/g, '');
}

describe('nested lists in the HTML output', () => {
  it.each(['ul', 'ol'])('puts a nested %s in the item above it', async (list) => {
    const html = `<${list}><li>a<${list}><li>b</li></${list}></li><li>END</li></${list}>`;
    expect(await output(html)).toBe(html);
  });

  it('keeps every level', async () => {
    const html = '<ul><li>a<ul><li>b<ul><li>c</li></ul></li></ul></li><li>END</li></ul>';
    expect(await output(html)).toBe(html);
  });

  it('leaves a list below an empty item where it is', async () => {
    const html = '<ul><li>a</li><li></li><li><ul><li>b</li></ul></li><li>END</li></ul>';
    const saved = await output(html);
    expect(saved).toContain('<li></li><li><ul><li>b</li></ul></li>');
  });

  it('leaves a list with no item above it where it is', async () => {
    const html = '<ul><li><ul><li>b</li></ul></li><li>END</li></ul>';
    expect(await output(html)).toBe(html);
  });
});
