// long-list.spec.js — a long list pastes without freezing the page: 800 items
// took 45 seconds, as Lexical renumbered the whole list for each new item (#366).
import { expect, test } from '@playwright/test';

const ITEMS = 800;

test('a list of 800 items pastes in seconds and is numbered', async ({ page }) => {
  await page.goto('/');
  const editor = page.locator('.editor-input');
  await editor.click();

  await editor.evaluate((element, count) => {
    const data = new DataTransfer();
    data.setData('text/html', `<ol>${'<li>item</li>'.repeat(count)}</ol>`);
    data.setData('text/plain', 'x');
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    // Firefox ignores clipboardData given to the constructor.
    Object.defineProperty(event, 'clipboardData', { value: data });
    element.dispatchEvent(event);
  }, ITEMS);

  const items = editor.locator('li');
  await expect(items).toHaveCount(ITEMS, { timeout: 15_000 });
  await expect(items.last()).toHaveAttribute('value', String(ITEMS));
});
