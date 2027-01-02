// `keepFormatting`, with the real Lexical nodes.
import { render, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import Editor from '../components/Editor';
import { keptAttributes } from '../utils/host-formatting';
import i18n from '../utils/i18n';
import { keptCellStyle } from '../utils/mark-host-styles';

async function output(initialValue, props = { keepFormatting: true }) {
  const onContentChange = jest.fn();
  render(
    <I18nextProvider i18n={i18n}>
      <Editor initialValue={initialValue} onContentChange={onContentChange} {...props} />
    </I18nextProvider>,
  );
  await waitFor(() => expect(onContentChange.mock.lastCall?.[0]).toContain('END'));
  return new DOMParser().parseFromString(onContentChange.mock.lastCall[0], 'text/html').body;
}

const style = (element) => element.getAttribute('style') ?? '';

describe('keepFormatting', () => {
  it.each([
    ['text colour', 'color: #ff5630', /color: (#ff5630|rgb\(255, 86, 48\))/],
    [
      'background colour',
      'background-color: #fedec8',
      /background-color: (#fedec8|rgb\(254, 222, 200\))/,
    ],
  ])('keeps %s', async (_what, declaration, expected) => {
    const body = await output(`<p><span style="${declaration}">x</span> END</p>`);
    expect([...body.querySelectorAll('[style]')].map(style).join(' ')).toMatch(expected);
  });

  it('keeps a colour on bold text', async () => {
    const body = await output('<p><span style="color: #ff5630"><b>x</b></span> END</p>');
    expect(body.querySelector('strong, b').closest('p').innerHTML).toMatch(/color:/);
  });

  it.each([
    ['a centred paragraph', '<p style="text-align: center">END</p>', 'p', /text-align: center/],
    ['an end-aligned heading', '<h2 style="text-align: end">END</h2>', 'h2', /text-align: end/],
    [
      'an indented paragraph',
      '<p style="text-indent: 40px">END</p>',
      'p',
      /padding-inline-start: 80px/,
    ],
    [
      'a centred block quote',
      '<blockquote style="text-align: center">END</blockquote>',
      'blockquote',
      /^text-align: center;$/,
    ],
    ['its own indent', '<p style="padding-inline-start: 80px">END</p>', 'p', /inline-start: 80px/],
  ])('keeps %s', async (_what, html, selector, expected) => {
    const body = await output(html);
    expect(style(body.querySelector(selector))).toMatch(expected);
  });

  it("keeps an ordered list's first number", async () => {
    const body = await output('<ol start="3"><li>END</li></ol>');
    expect(body.querySelector('ol').getAttribute('start')).toBe('3');
  });

  it('takes no other style from the content', async () => {
    const body = await output(
      '<p style="position: fixed"><span style="color: url(x); font-size: 99px">x</span> END</p>',
    );
    expect(body.innerHTML).not.toMatch(/fixed|url\(|99px/);
  });

  // CSSOM keeps these, so only the editor's own list refuses them.
  it.each(['var(--x)', 'red', 'rgba(0, 0, 0, 0)', '#00000000'])('refuses %s', async (value) => {
    const body = await output(`<p><span style="color: ${value}">x</span> END</p>`);
    expect(body.innerHTML).not.toMatch(/[^-]color:/);
  });

  it.each([true, false])('takes no style named by the content (keep: %s)', async (keep) => {
    const forged = 'data-host-style="position: fixed; background-image: url(x)"';
    const body = await output(
      `<p><span ${forged}>x</span><span style="color: red" ${forged}>y</span> END</p>`,
      { keepFormatting: keep },
    );
    expect(body.innerHTML).not.toMatch(/fixed|url\(/);
  });

  it.each([
    'font-weight: 700',
    'font-style: italic',
    'vertical-align: super',
    'vertical-align: sub',
    'text-decoration: underline',
    'text-decoration: line-through',
  ])('keeps %s on a coloured span', async (declaration) => {
    const html = `<p><span style="color: #ff5630; ${declaration}">x</span> END</p>`;
    const tags = (body) => [...body.querySelectorAll('p *:not(span)')].map((el) => el.tagName);
    const without = tags(await output(html, {}));
    const body = await output(html);
    expect(without.length).toBeGreaterThan(0);
    expect(tags(body)).toEqual(without);
    expect(body.innerHTML).toMatch(/color:/);
  });

  it.each([true, false])('writes no dir on a block quote (keep: %s)', async (keep) => {
    const body = await output('<blockquote>END</blockquote>', { keepFormatting: keep });
    expect(body.querySelector('blockquote').hasAttribute('dir')).toBe(false);
  });

  it('keeps only the colour of a background shorthand', async () => {
    const body = await output('<p><span style="background: url(x) #fedec8">x</span> END</p>');
    expect(body.innerHTML).toMatch(/background-color:/);
    expect(body.innerHTML).not.toMatch(/url\(/);
  });

  it('keeps no other block style', () => {
    const block = document.createElement('p');
    block.setAttribute('dir', 'ltr');
    block.setAttribute('style', 'position: fixed; text-align: center; color: red;');
    expect(keptAttributes(block)).toEqual({ style: 'text-align: center;' });
  });

  describe('cell colour', () => {
    const table = (cells) => `<table><tbody><tr>${cells}</tr></tbody></table><p>END</p>`;

    it.each([
      ['a data cell', '<td style="background-color: #ffebe6"><p>x</p></td>', 'td'],
      ['a header cell', '<th style="background-color: #fedec8"><p>x</p></th>', 'th'],
    ])('keeps the colour of %s and nothing else of its style', async (_what, cell, selector) => {
      const body = await output(table(cell.replace('style="', 'style="width: 90px; ')));
      const kept = style(body.querySelector(selector));
      expect(kept).toMatch(/^background-color: rgb\(\d+, \d+, \d+\);$/);
      expect(kept).not.toMatch(/width|border|vertical/);
    });

    it("does not turn the default header colour into the cell's own", async () => {
      const body = await output(table('<th><p>x</p></th><td><p>y</p></td>'));
      expect(body.querySelector('th').hasAttribute('style')).toBe(false);
      expect(body.querySelector('td').hasAttribute('style')).toBe(false);
    });

    // The editor's own list refuses these, called directly because jsdom drops
    // some of them before the serializer sees them.
    it.each(['url(x)', 'red', 'var(--x)', 'rgba(0, 0, 0, 0)', '#00000000', 'rgb(1, 2, 3) url(x)'])(
      'keptCellStyle refuses %s',
      (value) => {
        expect(keptCellStyle('td', `background-color: ${value}`)).toBe('');
        expect(keptCellStyle('th', `background-color: ${value}`)).toBe('');
      },
    );

    it('keptCellStyle keeps a plain colour and nothing else', () => {
      expect(keptCellStyle('td', 'width: 9px; background-color: #ffebe6; border: 1px')).toBe(
        'background-color: #ffebe6;',
      );
    });

    it('the header default applies to th only, not td', () => {
      expect(keptCellStyle('th', 'background-color: rgb(242, 243, 245)')).toBe('');
      expect(keptCellStyle('th', 'background-color: #F2F3F5')).toBe('');
      expect(keptCellStyle('td', 'background-color: rgb(242, 243, 245)')).toBe(
        'background-color: rgb(242, 243, 245);',
      );
      expect(keptCellStyle('td', 'background-color: #f2f3f5')).toBe('background-color: #f2f3f5;');
    });

    it('keeps no cell style when it is off', async () => {
      const body = await output(table('<td style="background-color: #ffebe6"><p>x</p></td>'), {});
      expect(body.querySelector('td').hasAttribute('style')).toBe(false);
    });
  });

  it('changes nothing when it is off', async () => {
    const body = await output(
      '<p style="text-align: center"><span style="color: #ff5630">x</span> END</p><ol start="3"><li>a</li></ol><blockquote style="text-align: center">q</blockquote>',
      {},
    );
    expect(body.innerHTML).not.toMatch(/color: (#|rgb)|text-align/);
    expect(body.querySelector('blockquote').attributes).toHaveLength(0);
  });

  // The first number is content: it is not formatting to keep or to drop (#339).
  it.each([
    ['5', '5'],
    ['0', '0'],
    ['-2', '-2'],
    ['1999', '1999'],
    ['1', null],
    ['x', null],
  ])('saves a list that starts at %s with it off', async (start, saved) => {
    const body = await output(`<ol start="${start}"><li>a END</li></ol>`, {});
    expect(body.querySelector('ol').getAttribute('start')).toBe(saved);
    expect(body.querySelector('ol').attributes).toHaveLength(saved === null ? 0 : 1);
  });

  it('saves the first number of a nested list with it off', async () => {
    const body = await output('<ul><li>a<ol start="4"><li>b END</li></ol></li></ul>', {});
    expect(body.querySelector('ul ol').getAttribute('start')).toBe('4');
  });

  it('keeps a negative first number with it on', async () => {
    const body = await output('<ol start="-2"><li>END</li></ol>');
    expect(body.querySelector('ol').getAttribute('start')).toBe('-2');
  });
});
