// The opt-in format controls, where focus and computed colour are real.
import { expect, test } from '@playwright/test';

import { expectReadableText } from './contrast.js';

const EDITOR = '.editor-input';

test.beforeEach(async ({ page }) => {
  await page.goto('/?formats=textColor,highlightColor,align,indent');
  await page.locator(EDITOR).click();
  await page.keyboard.type('one two');
});

test('indenting twice by keyboard keeps focus and the text', async ({ page }) => {
  await page.keyboard.press('ControlOrMeta+a');
  const more = page.getByRole('button', { name: 'Increase indent' });
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Indent level 1')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Indent level 2')).toBeVisible();
  await expect(more).toBeFocused();
  await expect(page.locator(EDITOR)).toHaveText('one two');
});

test('a colour chosen by keyboard keeps focus on the select', async ({ page }) => {
  await page.keyboard.press('ControlOrMeta+a');
  const colour = page.getByRole('combobox', { name: 'Text colour' });
  await colour.focus();
  await colour.selectOption('#bf2600');
  await expect(colour).toBeFocused();
  await colour.selectOption('#0747a6');
  await expect(colour).toBeFocused();
  await expect(page.locator(`${EDITOR} span[style*="color"]`)).toHaveText('one two');
  await expect(page.locator(EDITOR)).toHaveText('one two');
});

// A press that moves no selection leaves Lexical waiting for a mouse selection,
// which under load it could still be doing after the click in beforeEach (#196).
test('a press in the editor does not let a later format steal focus', async ({ page }) => {
  await page.keyboard.press('Home');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowRight');
  // Let the keys' own selectionchange events arrive before the press.
  await page.waitForTimeout(200);
  await page.locator(`${EDITOR} p`).dispatchEvent('pointerdown', { pointerType: 'mouse' });
  const colour = page.getByRole('combobox', { name: 'Text colour' });
  await colour.focus();
  await colour.selectOption('#bf2600');
  await expect(page.locator(`${EDITOR} span[style*="color"]`)).toHaveText('one');
  await expect(colour).toBeFocused();
});

for (const [name, control, value] of [
  ['coloured text', 'Text colour', '#403294'],
  ['highlighted text', 'Highlight', '#fff0b3'],
]) {
  test(`${name} stays readable in a dark editor`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.keyboard.press('ControlOrMeta+a');
    await page.getByRole('combobox', { name: control }).selectOption(value);
    await expectReadableText(page, `${EDITOR} span[style]`);
  });
}
