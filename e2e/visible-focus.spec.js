// visible-focus.spec.js — focus shows in Windows contrast themes (#275), and a
// selected image or rule is marked (#276).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';

// An outline that is drawn, not the transparent one of normal colors.
const outline = (locator) =>
  locator.evaluate((element) => {
    const style = getComputedStyle(element);
    const drawn = style.outlineStyle !== 'none' && style.outlineColor !== 'rgba(0, 0, 0, 0)';
    return drawn ? style.outlineStyle : 'none';
  });

const text = (value) => ({ type: 'text', version: 1, text: value });
const block = (type, children) => ({ type, version: 1, children });
// Loaded as editor state: WebKit cannot load an image from initial HTML (#219).
const STATE = {
  root: block('root', [
    block('paragraph', [
      text('before'),
      { type: 'image', version: 1, src: 'data:,', alt: 'Chart', decorative: false },
      text('after'),
    ]),
    { type: 'horizontalrule', version: 1 },
    block('paragraph', [text('end')]),
  ]),
};
const IMAGE = `${EDITOR} img[alt="Chart"]`;

async function load(page) {
  await page.goto('/');
  const editor = page.locator(EDITOR);
  await expect(editor).toBeVisible();
  await editor.evaluate((root, value) => {
    const lexical = root.__lexicalEditor;
    lexical.setEditorState(lexical.parseEditorState(value));
  }, STATE);
  await page.addStyleTag({ content: `${IMAGE} { display: inline-block; padding: 2px 8px; }` });
}

for (const forcedColors of ['none', 'active']) {
  test.describe(`forced colors ${forcedColors}`, () => {
    test.use({ contextOptions: { forcedColors } });

    test('an image selected with the keyboard is outlined', async ({ page }) => {
      await load(page);
      const image = page.locator(IMAGE);
      expect(await outline(image)).toBe('none');
      await image.click({ position: { x: 3, y: 4 } });
      await page.keyboard.press('ArrowRight');
      await expect.poll(() => outline(image)).toBe('solid');
      await expect(page.locator('pre')).toContainText('<img');
      await expect(page.locator('pre')).not.toContainText('selected');
    });

    test('a selected rule is outlined', async ({ page }) => {
      await load(page);
      const rule = page.locator(`${EDITOR} hr`);
      expect(await outline(rule)).toBe('none');
      await rule.click();
      await expect.poll(() => outline(rule)).toBe('solid');
    });
  });
}

// The checker's mark on a rule is its outline too, and stays when selected.
test("a selected rule keeps the accessibility checker's mark", async ({ page }) => {
  await page.route('**/__a11y-check', (route) =>
    route.fulfill({ json: [{ id: 'one', title: 'Finding', selector: 'hr' }] }),
  );
  await load(page);
  await page.getByRole('button', { name: 'Check accessibility' }).click();
  await page.getByRole('button', { name: 'Show in content' }).click();
  const rule = page.locator(`${EDITOR} hr`);
  await expect(rule).toHaveClass(/selected/);
  await expect.poll(() => rule.evaluate((hr) => getComputedStyle(hr).outlineWidth)).toBe('3px');
});

test.describe('keyboard focus in a contrast theme', () => {
  test.use({ contextOptions: { forcedColors: 'active' } });
  // WebKit does not emulate forced colors.
  test.skip(({ browserName }) => browserName === 'webkit');

  test('shows on a toolbar button, a dialog field and a checkbox', async ({ page }) => {
    await page.goto('/');
    const bold = page.getByRole('button', { name: 'Bold', exact: true });
    expect(await outline(bold)).toBe('none');
    await bold.focus();
    await expect.poll(() => outline(bold)).toBe('solid');

    await page.getByRole('button', { name: 'Insert Image' }).click();
    const dialog = page.getByRole('dialog');
    const checkbox = dialog.getByRole('checkbox', { name: 'This image is decorative' });
    await checkbox.focus();
    await expect.poll(() => outline(checkbox)).toBe('solid');
    const field = dialog.getByRole('textbox').first();
    await field.focus();
    await expect.poll(() => outline(field)).toBe('solid');
  });
});
