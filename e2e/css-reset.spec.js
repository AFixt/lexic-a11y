// css-reset.spec.js — with a CSS reset in the host page, such as Tailwind's,
// lists and headings in the editor still look like lists and headings (#378).
import { expect, test } from '@playwright/test';

const SEED = '<h2>Title</h2><p>Text</p><ul><li>one</li></ul><ol><li>two</li></ol>';

// What Tailwind's reset takes away from these elements.
const RESET = `
  *, ::before, ::after { margin: 0; padding: 0; box-sizing: border-box; }
  h1, h2, h3, h4, h5, h6 { font-size: inherit; font-weight: inherit; }
  ol, ul, menu { list-style: none; }
  select { border: 0 solid; background-color: transparent; color: inherit; }
  img { display: block; }
`;

test('lists and headings stay visible under a CSS reset', async ({ page }) => {
  // The dropdowns show only where the host offers their formats.
  await page.goto(`/?formats=textColor&seed=${encodeURIComponent(SEED)}`);
  const editor = page.locator('.editor-input');
  await expect(editor.locator('ol li')).toHaveCount(1);
  const list = page.getByRole('combobox', { name: 'Text colour' });
  const border = () => list.evaluate((element) => getComputedStyle(element).borderTopStyle);
  const plain = await border();
  await page.addStyleTag({ content: RESET });

  await expect(editor.locator('ul')).toHaveCSS('list-style-type', 'disc');
  await expect(editor.locator('ol')).toHaveCSS('list-style-type', 'decimal');
  await expect(editor.locator('ul')).toHaveCSS('padding-left', '40px');
  const size = (selector) =>
    editor.locator(selector).evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  expect(await size('h2')).toBeGreaterThan(await size('p'));
  // The two dropdowns of the toolbar keep their border too.
  expect(await border()).toBe(plain);
  await expect(list).not.toHaveCSS('border-top-width', '0px');
});
