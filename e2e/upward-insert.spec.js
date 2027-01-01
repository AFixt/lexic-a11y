// upward-insert.spec.js — an image or a link inserted over paragraphs selected
// from the bottom up replaces them, and Undo brings them back (#312).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const LINES = ['one', 'two', 'three', 'zzz'];
const HTML = LINES.map((line) => `<p>${line}</p>`).join('');

const blocks = (page) =>
  page
    .locator(`${EDITOR} > *`)
    .evaluateAll((all) => all.map((el) => (el.querySelector('img') ? 'IMG' : el.textContent)));

// The editor learns of a new selection a moment after the browser makes it.
const press = async (page, key) => {
  await page.keyboard.press(key);
  await page.waitForTimeout(150);
};

async function selectUpwards(page, from, up) {
  await page.goto(`/?seed=${encodeURIComponent(HTML)}`);
  await page.locator(`${EDITOR} > p`, { hasText: from }).click();
  await press(page, 'End');
  for (let n = 0; n < up; n += 1) await press(page, 'Shift+ArrowUp');
  await press(page, 'Shift+Home');
}

async function insertImage(page) {
  await page.getByRole('button', { name: 'Insert Image' }).click();
  await page.locator('#image-url').fill('https://example.com/a.png');
  await page.locator('#image-alt').fill('a picture');
  await page.getByRole('dialog').getByRole('button', { name: 'Insert', exact: true }).click();
}

async function insertLink(page) {
  await page.getByRole('button', { name: 'Insert Link' }).click();
  await page.locator('#link-url').fill('https://example.com/');
  await page.locator('#link-text').fill('NEW');
  await page.getByRole('dialog').getByRole('button', { name: 'Insert', exact: true }).click();
}

for (const [name, from, up, insert, after] of [
  ['an image over three paragraphs', 'three', 2, insertImage, ['IMG', 'zzz']],
  ['an image over two paragraphs', 'two', 1, insertImage, ['IMG', 'three', 'zzz']],
  ['a link over two paragraphs', 'two', 1, insertLink, ['NEW', 'three', 'zzz']],
]) {
  test(`${name} selected upwards, then Undo`, async ({ page }) => {
    await selectUpwards(page, from, up);

    await insert(page);
    await expect.poll(() => blocks(page)).toEqual(after);

    await press(page, 'ControlOrMeta+z');
    await expect.poll(() => blocks(page)).toEqual(LINES);
  });
}
