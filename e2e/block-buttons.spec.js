// block-buttons.spec.js — the heading, quote and code block buttons see the
// block around the caret, however deep the caret is (#249).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const LINK = '<a href="https://example.com/">link</a>';

const open = async (page, html) => {
  await page.goto(`/?seed=${encodeURIComponent(html)}`);
  await expect(page.locator(EDITOR)).toContainText(/\w/);
};
const button = (page, name) => page.getByRole('toolbar').getByRole('button', { name, exact: true });

for (const [html, name, block] of [
  [`<h2>${LINK}</h2>`, 'H2', 'h2'],
  [`<blockquote>${LINK} text</blockquote>`, 'Blockquote', 'blockquote'],
  [`<pre>${LINK}</pre>`, 'Code Block', 'code.editor-code, pre'],
  ['<blockquote><p>link</p></blockquote>', 'Blockquote', 'blockquote'],
]) {
  test(`${name} is on, and comes off, in ${html}`, async ({ page }) => {
    await open(page, html);
    await page.locator(EDITOR).getByText('link', { exact: true }).click();
    await expect(button(page, name)).toHaveAttribute('aria-pressed', 'true');
    await button(page, name).click();
    await expect(page.locator(EDITOR).locator(block)).toHaveCount(0);
    await expect(page.locator(EDITOR)).toContainText('link');
    await expect(button(page, name)).toHaveAttribute('aria-pressed', 'false');
  });
}

test('Clear Formatting takes away a quote of two paragraphs', async ({ page }) => {
  await open(page, '<blockquote><p>a</p><p>b</p></blockquote>');
  await page.locator(EDITOR).click();
  await page.keyboard.press('Control+a');
  await button(page, 'Clear Formatting').click();
  await expect(page.locator(`${EDITOR} blockquote`)).toHaveCount(0);
  await expect(page.locator(`${EDITOR} p`)).toHaveText(['a', 'b']);
});

test('Bullet List twice on a quote of two paragraphs leaves no paragraph in a paragraph', async ({
  page,
}) => {
  await open(page, '<blockquote><p>a</p><p>b</p></blockquote>');
  await page.locator(EDITOR).click();
  await page.keyboard.press('Control+a');
  await button(page, 'Bullet List').click();
  await button(page, 'Bullet List').click();
  await expect(page.locator(`${EDITOR} li`)).toHaveCount(0);
  await expect(page.locator(`${EDITOR} p p`)).toHaveCount(0);
  await expect(page.locator(EDITOR)).toContainText('a');
  await expect(page.locator(EDITOR)).toContainText('b');
});

test('Undo brings back a cleared heading that holds only a link', async ({ page }) => {
  await open(page, `<h2>${LINK}</h2>`);
  await page.locator(EDITOR).click();
  await page.keyboard.press('Control+a');
  await button(page, 'Clear Formatting').click();
  await expect(page.locator(`${EDITOR} h2`)).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(page.locator(`${EDITOR} h2`)).toHaveCount(1);
});
