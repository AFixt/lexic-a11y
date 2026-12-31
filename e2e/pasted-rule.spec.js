// pasted-rule.spec.js — a copied or cut horizontal rule arrives on paste (#281),
// with the real clipboard.
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';

async function load(page) {
  await page.goto(`/?seed=${encodeURIComponent('<p>start</p><hr><p>after</p>')}`);
  await expect(page.locator(`${EDITOR} hr`)).toBeVisible();
}

const blocks = (page) =>
  page
    .locator(`${EDITOR} > *`)
    .evaluateAll((elements) =>
      elements.map((element) => (element.tagName === 'HR' ? '<hr>' : element.textContent.trim())),
    );

for (const [name, key] of [
  ['copied', 'Control+c'],
  ['cut', 'Control+x'],
]) {
  test(`a ${name} rule arrives on paste`, async ({ page }) => {
    await load(page);
    await page.locator(`${EDITOR} hr`).click();
    await page.keyboard.press(key);
    // A press of normal length: right after a rule was selected, a click of 0 ms
    // can leave no caret in WebKit.
    await page.locator(`${EDITOR} p`).last().click({ delay: 100 });
    await page.keyboard.press('End');
    await page.keyboard.press('Control+v');
    await expect
      .poll(async () => (await blocks(page)).filter((block) => block === '<hr>').length)
      .toBe(name === 'copied' ? 2 : 1);
    await expect.poll(async () => (await blocks(page)).indexOf('after')).toBeGreaterThan(-1);
  });
}

test('a rule comes back when everything is cut and pasted', async ({ page }) => {
  await load(page);
  await page.locator(`${EDITOR} p`).first().click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+x');
  await expect(page.locator(`${EDITOR} hr`)).toHaveCount(0);
  await page.keyboard.press('Control+v');
  await expect(page.locator(`${EDITOR} hr`)).toHaveCount(1);
  await expect.poll(() => blocks(page)).toContain('start');
});
