// list-numbers-saved.spec.js — the saved HTML numbers an ordered list as the
// editor shows it (#339).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';

const saved = (page) => page.locator('pre');

const settle = (page) =>
  page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );

for (const start of [3, 0]) {
  test(`a list typed from ${start} is saved with that number`, async ({ page }) => {
    await page.goto('/');
    await page.locator(EDITOR).click();
    await page.keyboard.type(`${start}. first`);
    await page.keyboard.press('Enter');
    await page.keyboard.type('second');

    await expect(saved(page)).toContainText(`<ol start="${start}">`);
    await expect(saved(page)).toContainText('second');
  });
}

test('the items behind a rule put into a list keep their numbers', async ({ page }) => {
  await page.goto(
    `/?seed=${encodeURIComponent('<ol><li>one</li><li>two</li><li>three</li></ol>')}`,
  );
  await page.getByRole('listitem').filter({ hasText: 'two' }).click();
  await page.keyboard.press('Home');
  await settle(page);

  await page.getByRole('button', { name: 'Insert horizontal rule' }).click();

  await expect(saved(page)).toContainText(/<ol><li>.*one.*<\/li><\/ol><hr><ol start="2">/);
});
