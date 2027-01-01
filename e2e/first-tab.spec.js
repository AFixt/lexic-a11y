// first-tab.spec.js — with content loaded, Tab still starts at the top of the
// page. Loading puts the caret at the end of the content; written into the page,
// it made Firefox start the first Tab there, past all that is before the editor
// (#360).
import { expect, test } from '@playwright/test';

test('with content loaded, Tab starts at the top of the page and reaches the editor', async ({
  page,
}) => {
  await page.goto(`/?seed=${encodeURIComponent('<p>text</p>')}`);
  const editor = page.locator('.editor-input');
  await expect(editor).toContainText('text');

  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'HTML' })).toBeFocused();

  for (let presses = 0; presses < 30; presses += 1) {
    if (await editor.evaluate((element) => element === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(editor).toBeFocused();
});
