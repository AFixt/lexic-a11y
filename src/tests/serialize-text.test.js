// What the author typed survives the HTML cleanup, with the real Lexical nodes.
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
  return onContentChange.mock.lastCall[0];
}

const parse = (html) => new DOMParser().parseFromString(html, 'text/html');

describe('markup written as text', () => {
  const snippet = '<div class="carousel" style="x" tabindex="0">';
  const escaped = '&lt;div class="carousel" style="x" tabindex="0"&gt;';

  it.each([
    ['a paragraph', `<p>${escaped} END</p>`],
    ['a code block', `<pre>${escaped} END</pre>`],
    ['inline code', `<p><code>${escaped}</code> END</p>`],
    ['a list item', `<ul><li>${escaped} END</li></ul>`],
    ['a table cell', `<table><tr><td><p>${escaped} END</p></td></tr></table>`],
  ])('is kept in %s', async (_where, html) => {
    const out = await output(html);
    expect(parse(out).body.textContent).toContain(snippet);
  });

  it('still loses no class from a tag after a value holding ">"', async () => {
    const out = await output('<p><a href="https://example.com/?a=>b">link</a> END</p>');
    expect(parse(out).querySelector('[class]')).toBeNull();
  });
});
