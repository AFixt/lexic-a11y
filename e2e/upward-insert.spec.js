// upward-insert.spec.js — an image or a link inserted over paragraphs selected
// from the bottom up replaces them, and Undo brings them back (#312). So do
// Shift+Enter (#317), and an insert over a selection that ends in a table (#318).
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

for (const up of [true, false]) {
  test(`Shift+Enter over paragraphs selected ${up ? 'upwards' : 'downwards'}`, async ({ page }) => {
    if (up) await selectUpwards(page, 'three', 2);
    else {
      await page.goto(`/?seed=${encodeURIComponent(HTML)}`);
      await page.locator(`${EDITOR} > p`, { hasText: 'one' }).click();
      await press(page, 'Home');
      for (let n = 0; n < 2; n += 1) await press(page, 'Shift+ArrowDown');
      await press(page, 'Shift+End');
    }

    await press(page, 'Shift+Enter');
    await page.keyboard.type('X');

    await expect.poll(() => blocks(page)).toEqual(['X', 'zzz']);
    await expect(page.locator(`${EDITOR} > p`).first().locator('br')).toHaveCount(1);
  });
}

const TABLE = '<p>top</p><table><tbody><tr><td>a1</td><td>a2</td></tr></tbody></table><p>end</p>';

const shapes = (page) =>
  page.locator(`${EDITOR} > *`).evaluateAll((all) =>
    all.map((el) => {
      if (el.querySelector('img')) return 'IMG';
      return el.tagName === 'TABLE' ? 'TABLE' : el.textContent;
    }),
  );

for (const [name, insert, shown] of [
  ['an image', insertImage, 'IMG'],
  ['a link', insertLink, 'NEW'],
]) {
  for (const [from, after] of [
    ['top', [shown, 'end']],
    ['end', ['top', shown]],
  ]) {
    test(`${name} over a selection from "${from}" into a table, then Undo`, async ({ page }) => {
      await page.goto(`/?seed=${encodeURIComponent(TABLE)}`);
      await expect(page.locator(`${EDITOR} td`)).toHaveCount(2);
      await page.locator(`${EDITOR} > p`, { hasText: from }).click();
      await press(page, from === 'top' ? 'Home' : 'End');
      await press(page, from === 'top' ? 'Shift+ArrowDown' : 'Shift+ArrowUp');

      await insert(page);
      await expect.poll(() => shapes(page)).toEqual(after);

      await press(page, 'ControlOrMeta+z');
      await expect.poll(() => shapes(page)).toEqual(['top', 'TABLE', 'end']);
    });
  }
}
