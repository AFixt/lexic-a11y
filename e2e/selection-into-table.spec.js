// selection-into-table.spec.js — a selection from the text into a table removes
// or replaces the whole table cleanly (#307). Runs in all three engines.
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const ROWS = ['a', 'b', 'c']
  .map((row) => `<tr><td>${row}1</td><td>${row}2</td><td>${row}3</td></tr>`)
  .join('');
const HTML = `<p>top</p><table><tbody>${ROWS}</tbody></table><p>end</p>`;

// Each block's text; a table is shown with its number of rows.
const blocks = (page) =>
  page
    .locator(`${EDITOR} > *`)
    .evaluateAll((all) =>
      all.map((el) =>
        el.tagName === 'TABLE' ? `table of ${el.querySelectorAll('tr').length}` : el.textContent,
      ),
    );

// The editor learns of a new selection a moment after the browser makes it.
const press = async (page, key) => {
  await page.keyboard.press(key);
  await page.waitForTimeout(150);
};

async function select(page, from) {
  await page.goto(`/?seed=${encodeURIComponent(HTML)}`);
  await expect(page.locator(`${EDITOR} td`)).toHaveCount(9);
  const down = from === 'top';
  await page.locator(`${EDITOR} > p`, { hasText: from }).click();
  await press(page, down ? 'Home' : 'End');
  await press(page, down ? 'Shift+ArrowDown' : 'Shift+ArrowUp');
}

const paste = (type, value) => (page) =>
  page.locator(EDITOR).evaluate(
    (root, [kind, text]) => {
      const data = new DataTransfer();
      data.setData(kind, text);
      const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: data });
      root.dispatchEvent(event);
    },
    [type, value],
  );

const act = {
  'Delete': (page) => press(page, 'Delete'),
  'Backspace': (page) => press(page, 'Backspace'),
  'Enter': (page) => press(page, 'Enter'),
  'typing': (page) => page.keyboard.type('ZY'),
  'cut': (page) => press(page, 'ControlOrMeta+x'),
  'paste': paste('text/plain', 'ZY'),
  'HTML paste': paste('text/html', '<p>ZY</p>'),
};

for (const [from, key, after] of [
  ['top', 'Delete', ['', 'end']],
  ['top', 'Backspace', ['end']],
  ['top', 'Enter', ['', '', 'end']],
  ['top', 'typing', ['ZY', 'end']],
  ['top', 'cut', ['', 'end']],
  ['top', 'paste', ['ZY', 'end']],
  ['top', 'HTML paste', ['ZY', 'end']],
  ['end', 'Delete', ['top', '']],
  ['end', 'Backspace', ['top', '']],
  ['end', 'typing', ['top', 'ZY']],
  ['end', 'cut', ['top', '']],
  ['end', 'paste', ['top', 'ZY']],
  ['end', 'HTML paste', ['top', 'ZY']],
]) {
  test(`${key} on a selection from "${from}" into a table`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await select(page, from);

    await act[key](page);

    await expect.poll(() => blocks(page)).toEqual(after);
    expect(errors).toEqual([]);
  });
}

// A real paste, with the keys: this froze the tab on a selection from below.
for (const from of ['top', 'end']) {
  for (const keys of ['ControlOrMeta+v', 'ControlOrMeta+Shift+v']) {
    test(`${keys} on a selection from "${from}" into a table`, async ({ page }) => {
      await select(page, from);
      // Copy the word below or above first, then select again.
      const word = from === 'top' ? 'end' : 'top';
      await page.locator(`${EDITOR} > p`, { hasText: word }).click();
      await press(page, 'Home');
      await press(page, 'Shift+End');
      await press(page, 'ControlOrMeta+c');
      const down = from === 'top';
      await page.locator(`${EDITOR} > p`, { hasText: from }).click();
      await press(page, down ? 'Home' : 'End');
      await press(page, down ? 'Shift+ArrowDown' : 'Shift+ArrowUp');

      await press(page, keys);

      const after = down ? ['end', 'end'] : ['top', 'top'];
      await expect.poll(() => blocks(page)).toEqual(after);
    });
  }
}

// Cut or Delete first, then paste: both froze Chromium on the table left behind.
for (const key of ['ControlOrMeta+x', 'Delete']) {
  test(`${key}, then paste, after a selection from below`, async ({ page }) => {
    await select(page, 'end');
    await press(page, key);
    await expect.poll(() => blocks(page)).toEqual(['top', '']);

    await paste('text/plain', 'ZY')(page);

    await expect.poll(() => blocks(page)).toEqual(['top', 'ZY']);
  });
}

// With a table at both ends, Select All starts inside a cell.
const CELLS = '<table><tbody><tr><td>x1</td><td>x2</td></tr></tbody></table>';

for (const [name, html] of [
  ['tables at both ends', `${CELLS}<p>mid</p>${CELLS}`],
  ['two tables alone', `${CELLS}${CELLS}`],
]) {
  for (const [key, text] of [
    ['Delete', ''],
    ['cut', ''],
    ['typing', 'ZY'],
    ['paste', 'ZY'],
  ]) {
    test(`Select All, then ${key}, with ${name}`, async ({ page }) => {
      await page.goto(`/?seed=${encodeURIComponent(html)}`);
      await expect(page.locator(`${EDITOR} table`)).toHaveCount(2);
      await page.locator(`${EDITOR} td`).first().click();
      await press(page, 'ControlOrMeta+a');

      await act[key](page);

      await expect(page.locator(`${EDITOR} table`)).toHaveCount(0);
      await expect.poll(async () => (await blocks(page)).join('')).toBe(text);
    });
  }
}

// Paragraphs selected from the bottom up were not pasted over (#310).
for (const [name, type, value, after] of [
  ['plain text', 'text/plain', 'CLIP', ['CLIP', 'zzz']],
  ['one HTML paragraph', 'text/html', '<p>CLIP</p>', ['CLIP', 'zzz']],
  ['two HTML paragraphs', 'text/html', '<p>C1</p><p>C2</p>', ['C1', 'C2', 'zzz']],
]) {
  test(`${name} replaces paragraphs selected upwards`, async ({ page }) => {
    await page.goto(`/?seed=${encodeURIComponent('<p>one</p><p>two</p><p>three</p><p>zzz</p>')}`);
    await page.locator(`${EDITOR} > p`, { hasText: 'three' }).click();
    for (const key of ['End', 'Shift+ArrowUp', 'Shift+ArrowUp', 'Shift+Home']) {
      await press(page, key);
    }

    await paste(type, value)(page);

    await expect.poll(() => blocks(page)).toEqual(after);
  });
}
