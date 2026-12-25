// table-caption.spec.js — a captioned table from initialValue loads, edits and
// saves with its caption, and keeps the table's keyboard behaviour (#214).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const SEED =
  '<p>before</p><table><caption>Prices</caption><tbody><tr><th>Item</th><td>one</td></tr><tr><th>Two</th><td>two</td></tr></tbody></table><p>after</p>';

test('a captioned table is edited and saved with its caption', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`/?seed=${encodeURIComponent(SEED)}`);

  const table = page.getByRole('table', { name: 'Prices' });
  await expect(table).toBeVisible();

  await table.getByText('Item').click();
  await page.keyboard.press('End');
  await page.keyboard.type('A');
  await page.keyboard.press('Tab');
  await page.keyboard.press('End');
  await page.keyboard.type('B');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('End');
  await page.keyboard.type('C');
  await expect(table.locator('td, th')).toHaveText([/A/, /B/, 'Two', /C/]);

  // Leaving by the arrows reaches the text on either side: focus is not trapped.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('End');
  await page.keyboard.type('D');
  await table.getByText(/A/).click();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('End');
  await page.keyboard.type('E');
  await expect(page.locator(`${EDITOR} > p`)).toHaveText([/E/, /D/]);

  // Cells still drag-select.
  await table.getByText(/A/).hover();
  await page.mouse.down();
  await table.getByText(/C/).hover();
  await page.mouse.up();
  await expect(page.locator(`${EDITOR} table`)).toHaveClass(/editor-table-selection/);

  const output = page.locator('pre, textarea').filter({ hasText: '<table>' }).first();
  await expect(output).toContainText('<table><caption>Prices</caption>');
  expect(errors).toEqual([]);
});
