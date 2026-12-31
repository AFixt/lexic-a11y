// table-selection.spec.js — a caret is there after a cell selection, and a table
// keeps out what follows it (#250).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const TABLE =
  '<p>a</p><table><tbody><tr><td>h1</td><td>h2</td></tr>' +
  '<tr><td>c1</td><td>c2</td></tr></tbody></table><p>zz</p>';

const open = async (page) => {
  await page.goto(`/?seed=${encodeURIComponent(TABLE)}`);
  await expect(page.locator(`${EDITOR} td`)).toHaveCount(4);
  await page.locator(`${EDITOR} td`).first().click();
  await page.keyboard.press('End');
};
const cells = (page) => page.locator(`${EDITOR} td`);
const outside = (page) => page.locator(`${EDITOR} > p`);

for (const [name, select] of [
  ['Shift+Down', ['Shift+ArrowDown']],
  ['Shift+Right twice', ['Shift+ArrowRight', 'Shift+ArrowRight']],
]) {
  test(`${name}, Delete, then typing stays in the table`, async ({ page }) => {
    await open(page);
    for (const key of select) await page.keyboard.press(key);
    await page.keyboard.press('Delete');
    await page.keyboard.type('X');
    await expect(cells(page).filter({ hasText: 'X' })).toHaveCount(1);
    await expect(outside(page)).toHaveText(['a', 'zz']);
    await expect(cells(page).first()).toHaveText('X');
  });

  test(`${name}, then typing stays in the table and keeps the text`, async ({ page }) => {
    await open(page);
    for (const key of select) await page.keyboard.press(key);
    await page.keyboard.type('XY');
    await expect(cells(page).filter({ hasText: 'XY' })).toHaveCount(1);
    await expect(outside(page)).toHaveText(['a', 'zz']);
    await expect(page.locator(`${EDITOR} table`)).toContainText('h1');
  });
}

// One Shift+Down selects the caret's own cell, and shows just that one.
test('Delete empties the cells that are shown as selected', async ({ page }) => {
  await open(page);
  const highlighted = () =>
    cells(page).evaluateAll((all) =>
      all.filter((cell) => cell.style.backgroundColor).map((cell) => cell.textContent),
    );

  await page.keyboard.press('Shift+ArrowDown');
  await expect.poll(highlighted).toEqual(['h1']);
  await page.keyboard.press('Shift+ArrowDown');
  await expect.poll(highlighted).toEqual(['h1', 'c1']);
  await page.keyboard.press('Delete');
  await expect(cells(page)).toHaveText(['', 'h2', '', 'c2']);
});

test('Backspace after a table leaves the paragraph where it is', async ({ page }) => {
  await open(page);
  await outside(page).filter({ hasText: 'zz' }).click();
  await page.keyboard.press('Home');
  await page.keyboard.press('Backspace');
  await expect(cells(page)).toHaveText(['h1', 'h2', 'c1', 'c2']);
  await expect(outside(page)).toHaveText(['a', 'zz']);
});
