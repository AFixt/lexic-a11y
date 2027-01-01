// input-method.spec.js — text from an input method over table cells, or over
// paragraphs selected from the bottom up, goes where ordinary typing goes (#326).
// Chromium only: the events are sent through its developer protocol.
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const TABLE =
  '<p>a</p><table><tbody><tr><td>h1</td><td>h2</td></tr>' +
  '<tr><td>c1</td><td>c2</td></tr></tbody></table><p>zz</p>';

test.skip(({ browserName }) => browserName !== 'chromium', 'needs the developer protocol');

// The editor learns of a new selection a moment after the browser makes it.
const press = async (page, key) => {
  await page.keyboard.press(key);
  await page.waitForTimeout(150);
};

// What an input method sends: a key press with code 229, then the composition.
async function compose(page, key) {
  const input = await page.context().newCDPSession(page);
  await input.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key,
    windowsVirtualKeyCode: 229,
  });
  await input.send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 });
  await input.send('Input.insertText', { text: '日' });
}

const blocks = (page) =>
  page.locator(`${EDITOR} > p`).evaluateAll((all) => all.map((el) => el.textContent));

for (const key of ['Process', 'n']) {
  test(`over selected cells, key "${key}", the text goes into the last one`, async ({ page }) => {
    await page.goto(`/?seed=${encodeURIComponent(TABLE)}`);
    const cells = page.locator(`${EDITOR} td`);
    await cells.first().click();
    await press(page, 'End');
    await press(page, 'Shift+ArrowDown');
    await press(page, 'Shift+ArrowDown');

    await compose(page, key);

    await expect(cells).toHaveText(['h1', 'h2', 'c1日', 'c2']);
    await expect.poll(() => blocks(page)).toEqual(['a', 'zz']);
  });

  test(`over paragraphs selected upwards, key "${key}", nothing extra stays`, async ({ page }) => {
    await page.goto(`/?seed=${encodeURIComponent('<p>aa bb</p><p>cc dd</p><p>end</p>')}`);
    await page.locator(`${EDITOR} > p`, { hasText: 'cc dd' }).click();
    await press(page, 'End');
    await press(page, 'Shift+ArrowUp');
    await press(page, 'Shift+Home');

    await compose(page, key);

    // Exact text: a zero-width space would show here.
    await expect.poll(() => blocks(page)).toEqual(['日', 'end']);
  });
}

// A shortcut that the input method takes is no typing: the selection stays.
test('Control with a key of code 229 keeps the cells selected', async ({ page }) => {
  await page.goto(`/?seed=${encodeURIComponent(TABLE)}`);
  const cells = page.locator(`${EDITOR} td`);
  await cells.first().click();
  await press(page, 'End');
  await press(page, 'Shift+ArrowDown');
  await press(page, 'Shift+ArrowDown');
  const highlighted = () =>
    cells.evaluateAll((all) => all.filter((c) => c.style.backgroundColor).length);
  await expect.poll(highlighted).toBe(2);

  const input = await page.context().newCDPSession(page);
  await input.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Process',
    windowsVirtualKeyCode: 229,
    modifiers: 2,
  });
  await page.waitForTimeout(150);

  expect(await highlighted()).toBe(2);
});
