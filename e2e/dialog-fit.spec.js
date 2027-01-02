// dialog-fit.spec.js — the dialogs fit a zoomed window, and their text can be
// read in dark mode (#263).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';

const openDialog = async (page, name) => {
  await page.goto(`/?seed=${encodeURIComponent('<p>alpha</p>')}`);
  await expect(page.locator(EDITOR)).toContainText('alpha');
  await page.getByRole('toolbar').getByRole('button', { name, exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.link-dialog input:focus')).toHaveCount(1);
};

// 640x360 is 1280x720 at 200% zoom, and 320x256 is 1280x1024 at 400%.
for (const [width, height] of [
  [640, 360],
  [320, 256],
]) {
  test.describe(`in a ${width}x${height} window`, () => {
    test.use({ viewport: { width, height } });

    for (const name of ['Insert Link', 'Insert Image', 'Insert Table']) {
      test(`${name}: Cancel can be clicked`, async ({ page }) => {
        await openDialog(page, name);
        const cancel = page.getByRole('dialog').getByRole('button', { name: 'Cancel' });

        await cancel.focus();
        await expect(cancel).toBeInViewport({ ratio: 1 });
        await cancel.click();

        await expect(page.getByRole('dialog')).toHaveCount(0);
      });
    }
  });
}

// Firefox and WebKit do not scroll to a control that already shows in part.
test.describe('with the keyboard in a 320x256 window', () => {
  test.use({ viewport: { width: 320, height: 256 } });

  for (const name of ['Insert Link', 'Insert Image', 'Insert Table']) {
    test(`${name}: the control with the focus is fully in view`, async ({ page }) => {
      await openDialog(page, name);
      // Text so that "Insert" is enabled and a stop as well.
      await page.locator('.link-dialog input:focus').fill('3');
      const stops = await page.locator('.link-dialog :is(input, button):enabled:visible').count();

      // Past the last control and back: Tab goes round inside the dialog.
      for (const key of ['Tab', 'Shift+Tab']) {
        for (let press = 0; press < stops; press += 1) {
          await page.keyboard.press(key);
          await expect(page.locator(':focus')).toBeInViewport({ ratio: 0.99 });
        }
      }
    });
  }
});

test.describe('in dark mode', () => {
  test.use({ colorScheme: 'dark' });

  test('the alt text hint has the colour of the editor text', async ({ page }) => {
    await openDialog(page, 'Insert Image');

    await expect(page.locator('.link-dialog .form-hint')).toHaveCSS('color', 'rgb(230, 230, 230)');
  });
});
