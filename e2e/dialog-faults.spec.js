// dialog-faults.spec.js — dialogs and tooltips: what is typed is not lost, the
// focus comes back, errors are said, and a link keeps its rel and target (#395).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';

const button = (page, name) => page.getByRole('button', { name, exact: true });

const open = async (page, content = '<p>aa</p>') => {
  await page.goto(`/?seed=${encodeURIComponent(content)}`);
  await expect(page.locator(EDITOR)).toContainText('aa');
};

// Press on `from`, release at a corner of the page, beside every dialog
async function dragOut(page, from) {
  const box = await from.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(3, 3, { steps: 4 });
  await page.mouse.up();
}

const DIALOGS = [
  ['Insert Link', 'Insert Link', (dialog) => dialog.locator('#link-url')],
  ['Insert Image', 'Insert Image', (dialog) => dialog.locator('#image-url')],
  ['Insert Table', 'Insert Table', (dialog) => dialog.locator('#table-rows')],
  ['Show Help', 'Editor Shortcuts', (dialog) => dialog.getByRole('heading').first()],
];

for (const [toggle, name, inside] of DIALOGS) {
  test(`the ${name} dialog stays open after a drag out of it or into it`, async ({ page }) => {
    await open(page);
    await button(page, toggle).click();
    const dialog = page.getByRole('dialog', { name });
    await expect(dialog).toBeVisible();

    await dragOut(page, inside(dialog));
    await expect(dialog).toBeVisible();

    const box = await inside(dialog).boundingBox();
    await page.mouse.move(3, 3);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
    await page.mouse.up();
    await expect(dialog).toBeVisible();

    // A real click beside it still closes it.
    await page.mouse.click(3, 3);
    await expect(dialog).toHaveCount(0);
    await expect(button(page, toggle)).toBeFocused();
  });
}

test('a click beside the help gives the focus back inside a focusable element', async ({
  page,
}) => {
  await open(page);
  // The usual target of a skip link
  await page.evaluate(() => document.getElementById('root').setAttribute('tabindex', '-1'));
  await button(page, 'Show Help').focus();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Close documentation')).toBeFocused();

  await page.mouse.click(3, 3);

  await expect(button(page, 'Show Help')).toBeFocused();
});

test('the tooltip of the focused button stays when the pointer passes', async ({ page }) => {
  await open(page);
  const tooltip = page.getByRole('tooltip');
  await button(page, 'Bold').focus();
  await page.keyboard.press('ArrowRight');
  await expect(button(page, 'Italic')).toBeFocused();
  await expect(tooltip).toContainText('Italic');

  await button(page, 'Italic').hover();
  await page.mouse.move(3, 300);
  await page.waitForTimeout(500);
  await expect(tooltip).toContainText('Italic');

  // Also after the pointer has shown another one.
  await button(page, 'Bold').hover();
  await expect(tooltip).toContainText('Bold');
  await page.mouse.move(3, 300);
  await expect(tooltip).toContainText('Italic');

  // Escape dismisses it for good.
  await page.keyboard.press('Escape');
  await button(page, 'Italic').hover();
  await page.mouse.move(3, 300);
  await page.waitForTimeout(500);
  await expect(tooltip).toHaveCount(0);
});

test('a table size outside the limits says why Insert is off', async ({ page }) => {
  await open(page);
  await button(page, 'Insert Table').click();
  const dialog = page.getByRole('dialog', { name: 'Insert Table' });
  const rows = dialog.locator('#table-rows');

  await rows.fill('30');
  await expect(rows).toHaveAttribute('aria-invalid', 'true');
  await expect(rows).toHaveAccessibleDescription('Enter a number from 1 to 20.');
  await expect(dialog.getByRole('alert')).toHaveText('Enter a number from 1 to 20.');
  await expect(button(page, 'Insert')).toBeDisabled();

  await rows.fill('3');
  await expect(rows).not.toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await expect(button(page, 'Insert')).toBeEnabled();
});

test('a new address leaves the rel and target of a link', async ({ page }) => {
  await open(
    page,
    '<p>aa <a href="https://a.example/" rel="nofollow ugc" target="_self">lnk</a></p>',
  );
  await page.locator(EDITOR).getByText('lnk').click();
  await button(page, 'Edit Link').click();
  await page.locator('#link-url').fill('https://b.example/');
  await button(page, 'Insert').click();

  const link = page.locator(`${EDITOR} a`);
  await expect(link).toHaveAttribute('href', 'https://b.example/');
  await expect(link).toHaveAttribute('rel', 'nofollow ugc');
  await expect(link).toHaveAttribute('target', '_self');
});

for (const [toggle, field] of [
  ['Insert Link', '#link-url'],
  ['Insert Image', '#image-url'],
]) {
  test(`Escape while composing does not close the ${toggle} dialog`, async ({ page }) => {
    await open(page);
    await button(page, toggle).click();
    const dialog = page.getByRole('dialog', { name: toggle });
    await dialog.locator(field).focus();

    await dialog.locator(field).evaluate((input) => {
      const init = { key: 'Escape', isComposing: true, bubbles: true, cancelable: true };
      input.dispatchEvent(new KeyboardEvent('keydown', init));
    });
    await page.waitForTimeout(200);
    await expect(dialog).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });
}

test('the image dialog takes no script address', async ({ page }) => {
  await open(page);
  await button(page, 'Insert Image').click();
  const dialog = page.getByRole('dialog', { name: 'Insert Image' });
  const url = dialog.locator('#image-url');
  await dialog.locator('#image-alt').fill('a dot');

  await url.fill('javascript:alert(1)');
  await expect(url).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByRole('alert')).toContainText('valid');
  await expect(button(page, 'Insert')).toBeDisabled();

  await url.fill('data:image/gif;base64,R0lGODlhAQABAAAAACw=');
  await expect(url).toHaveAttribute('aria-invalid', 'false');
  await expect(button(page, 'Insert')).toBeEnabled();
});
