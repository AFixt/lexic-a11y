// link-dialog.spec.js — after a link is edited from a caret, typing leaves it
// whole (#290), and addresses typed without a scheme get one (#291).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const SEED = '<p>one <a href="https://example.com/">link bold</a> end</p>';

const open = async (page) => {
  await page.goto(`/?seed=${encodeURIComponent(SEED)}`);
  await expect(page.locator(`${EDITOR} a`)).toHaveText('link bold');
};

// The editor learns of a new caret a moment after the browser moves it, so open
// again until the dialog shows the link.
const submit = async (page, fill) => {
  await expect(async () => {
    if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
    await page.keyboard.press('Control+k');
    await expect(page.locator('#link-text')).toHaveValue('link bold', { timeout: 500 });
  }).toPass();
  for (const [field, value] of Object.entries(fill)) await page.locator(field).fill(value);
  await page.getByRole('dialog').getByRole('button', { name: 'Insert' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator(EDITOR)).toBeFocused();
};

const caretInLink = async (page) => {
  await page.locator(`${EDITOR} a`).click();
};

for (const [change, fill, text] of [
  ['URL', { '#link-url': 'https://example.org/' }, 'link bold'],
  ['text', { '#link-text': 'other words' }, 'other words'],
]) {
  test(`editing a link's ${change} from a caret keeps the link when typing`, async ({ page }) => {
    await open(page);
    await caretInLink(page);
    await submit(page, fill);
    await page.keyboard.type('Z');
    await expect(page.locator(`${EDITOR} a`)).toHaveText(text);
    await expect(page.locator(`${EDITOR} p`)).toHaveText(`one ${text}Z end`);
  });
}

for (const [typed, href] of [
  ['www.example.com/a', 'https://www.example.com/a'],
  ['www.a.example:8080/x', 'https://www.a.example:8080/x'],
  ['me@example.com', 'mailto:me@example.com'],
  ['page.html', 'page.html'],
]) {
  test(`the link dialog saves ${typed} as ${href}`, async ({ page }) => {
    await open(page);
    await caretInLink(page);
    await submit(page, { '#link-url': typed });
    await expect(page.locator(`${EDITOR} a`)).toHaveAttribute('href', href);
  });
}

// With table cells selected, Insert in the link dialog did nothing (#349).
test('selected table cells offer no link', async ({ page }) => {
  const html =
    '<table><tbody><tr><td>h1</td><td>h2</td></tr>' +
    '<tr><td>c1</td><td>c2</td></tr></tbody></table><p>zz</p>';
  await page.goto(`/?seed=${encodeURIComponent(html)}`);
  const cells = page.locator('.editor-input td');
  const button = page.getByRole('toolbar').getByRole('button', { name: 'Insert Link' });
  await cells.first().click({ delay: 80 });
  await expect(button).toHaveAttribute('aria-disabled', 'false');
  for (const key of ['End', 'Shift+ArrowDown']) {
    await page.keyboard.press(key);
    await page.waitForTimeout(100);
  }

  await expect(button).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('ControlOrMeta+k');
  await button.click({ force: true });
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.locator('.editor-input > p').click();
  await expect(button).toHaveAttribute('aria-disabled', 'false');
});
