// list-shortcuts.spec.js — the list shortcuts work with the keys a person
// presses: with Shift held, a digit key sends another character (#330).
import { expect, test } from '@playwright/test';

for (const [digit, list] of [
  ['Digit8', 'ul'],
  ['Digit7', 'ol'],
]) {
  test(`Control+Shift+${digit} makes the line a <${list}> item`, async ({ page }) => {
    await page.goto('/');
    const editor = page.locator('.editor-input');
    await editor.click();
    await page.keyboard.type('alpha');
    await page.keyboard.press(`Control+Shift+${digit}`);
    await expect(editor.locator(`${list} > li`)).toHaveText('alpha');
  });
}
