// host-dialog.spec.js — the editor inside a modal dialog of the host page: the
// editor's own dialogs and tooltips leave that dialog open, and the tooltips
// show above it (#364).
import { expect, test } from '@playwright/test';

// Move the whole app into a native modal dialog, as a host would show it.
test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.editor-input')).toBeVisible();
  await page.evaluate(() => {
    const dialog = document.createElement('dialog');
    dialog.id = 'host';
    dialog.style.cssText = 'width: 90%; height: 90%';
    document.body.append(dialog);
    dialog.append(document.getElementById('root'));
    dialog.showModal();
  });
});

const button = (page, name) => page.getByRole('toolbar').getByRole('button', { name, exact: true });
const hostIsOpen = (page) => page.locator('#host').evaluate((dialog) => dialog.open);

for (const name of ['Insert Link', 'Insert Image', 'Insert Table', 'Show Help']) {
  test(`Escape in the dialog of ${name} leaves the dialog of the host open`, async ({ page }) => {
    await page.locator('.editor-input').click();
    // Lexical learns of the click a moment later, and then takes the focus back.
    await expect
      .poll(() =>
        page
          .locator('.editor-input')
          .evaluate((root) => Boolean(root.__lexicalEditor.getEditorState()._selection)),
      )
      .toBe(true);
    await button(page, name).focus();
    await page.keyboard.press('Enter');
    const own = page.locator('#root').getByRole('dialog');
    await expect(own).toHaveCount(1);
    await expect(own.locator(':focus')).toHaveCount(1);

    await page.keyboard.press('Escape');

    await expect(own).toHaveCount(0);
    expect(await hostIsOpen(page)).toBe(true);
  });
}

test('a tooltip shows above the dialog of the host, and Escape closes only it', async ({
  page,
}) => {
  await button(page, 'Bold').focus();
  const tooltip = page.getByRole('tooltip');
  await expect(tooltip).toBeVisible();
  const onTop = await tooltip.evaluate((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  });
  expect(onTop).toBe(true);

  await page.keyboard.press('Escape');

  await expect(tooltip).toHaveCount(0);
  expect(await hostIsOpen(page)).toBe(true);
});

// The focus does not have to be on the button that has the tooltip.
for (const [where, focus] of [
  ['in the text', (page) => page.locator('.editor-input').focus()],
  ['on another button', (page) => button(page, 'Italic').focus()],
]) {
  test(`Escape with a hover tooltip and the focus ${where} closes only the tooltip`, async ({
    page,
  }) => {
    await focus(page);
    await button(page, 'Bold').hover();
    const tooltip = page.getByRole('tooltip', { name: /bold/i });
    await expect(tooltip).toBeVisible();

    await page.keyboard.press('Escape');

    await expect(page.getByRole('tooltip')).toHaveCount(0);
    expect(await hostIsOpen(page)).toBe(true);

    // With no tooltip, the key is the host's again.
    await page.keyboard.press('Escape');
    await expect.poll(() => hostIsOpen(page)).toBe(false);
  });
}

// Dialogs of component libraries listen for the key themselves.
test('Escape in the editor does not reach a key listener of the host', async ({ page }) => {
  await page.evaluate(() => {
    window.hostKeys = [];
    document.getElementById('host').addEventListener('keydown', (e) => window.hostKeys.push(e.key));
  });
  await button(page, 'Insert Link').focus();
  await page.keyboard.press('Enter');
  const own = page.locator('#root').getByRole('dialog');
  await expect(own.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(own).toHaveCount(0);

  await expect(page.getByRole('tooltip')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toHaveCount(0);

  expect(await page.evaluate(() => window.hostKeys)).not.toContain('Escape');
});
