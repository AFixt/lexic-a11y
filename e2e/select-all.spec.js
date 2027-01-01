// select-all.spec.js — Select All takes everything, also when the content starts
// with a table (#311). Runs in all three engines.
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const TABLE =
  '<table><tbody><tr><td>a1</td><td>a2</td></tr><tr><td>a3</td><td>a4</td></tr></tbody></table>';
const HTML = `${TABLE}<p>text</p>`;

const press = async (page, key) => {
  await page.keyboard.press(key);
  await page.waitForTimeout(200);
};

const content = (page) =>
  page
    .locator(`${EDITOR} > *`)
    .evaluateAll((all) =>
      all.map((el) => (el.tagName === 'TABLE' ? `table:${el.textContent}` : el.textContent)),
    );

for (const [name, act, after] of [
  ['Delete', (page) => press(page, 'Delete'), ''],
  ['Backspace', (page) => press(page, 'Backspace'), ''],
  ['typing', (page) => page.keyboard.type('ZY'), 'ZY'],
  ['cut', (page) => press(page, 'ControlOrMeta+x'), ''],
  [
    'paste',
    (page) =>
      page.locator(EDITOR).evaluate((root) => {
        const data = new DataTransfer();
        data.setData('text/plain', 'ZY');
        const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'clipboardData', { value: data });
        root.dispatchEvent(event);
      }),
    'ZY',
  ],
]) {
  test(`Select All, then ${name}, takes a leading table too`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`/?seed=${encodeURIComponent(HTML)}`);
    await page.locator(`${EDITOR} > p`).click();
    await press(page, 'ControlOrMeta+a');

    await act(page);

    await expect.poll(async () => (await content(page)).join('|')).toBe(after);
    expect(errors).toEqual([]);
  });
}
