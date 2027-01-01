// paste-file.spec.js — pasting a file alone, such as a screenshot, leaves the
// selected text (#373). A scripted paste event does not show the fault, so this
// one uses the real clipboard.
import { expect, test } from '@playwright/test';

test('pasting a screenshot keeps the selected text', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  }
  await page.goto('/');
  const editor = page.locator('.editor-input');
  await editor.click();
  await page.keyboard.type('alpha beta');

  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    const image = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]);
    window.pasted = 0;
    document.addEventListener('paste', () => (window.pasted += 1), true);
  });
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+v');
  await expect.poll(() => page.evaluate(() => window.pasted)).toBe(1);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type('!');

  await expect(editor).toHaveText('alpha beta!');
});
