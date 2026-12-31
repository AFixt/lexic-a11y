// toolbar-rtl.spec.js — Left and Right follow the screen in a right-to-left
// page (#264). Home and End still go to the first and last button.
import { expect, test } from '@playwright/test';

for (const [direction, forward, back] of [
  ['ltr', 'ArrowRight', 'ArrowLeft'],
  ['rtl', 'ArrowLeft', 'ArrowRight'],
]) {
  test(`arrows in a ${direction} toolbar`, async ({ page }) => {
    await page.goto('/');
    const buttons = page.getByRole('toolbar').getByRole('button');
    await expect(buttons.first()).toBeVisible();
    await page.evaluate((value) => document.documentElement.setAttribute('dir', value), direction);

    await buttons.first().focus();
    await page.keyboard.press(forward);
    const second = await page.evaluate(() => document.activeElement.getBoundingClientRect().x);
    const first = (await buttons.first().boundingBox()).x;
    // The next button is the one beside it, on the side of the arrow.
    expect(Math.sign(second - first)).toBe(forward === 'ArrowRight' ? 1 : -1);

    await page.keyboard.press(back);
    await expect(buttons.first()).toBeFocused();
    await page.keyboard.press('End');
    await page.keyboard.press(forward);
    await expect(buttons.first()).toBeFocused();
    await page.keyboard.press('Home');
    await expect(buttons.first()).toBeFocused();
  });
}
