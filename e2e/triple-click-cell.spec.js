// triple-click-cell.spec.js — a triple click in a table cell selects that cell's
// text only (#305). Runs in all three engines.
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const table = (...rows) =>
  `<table><tbody>${rows
    .map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`)
    .join('')}</tbody></table><p>zz</p>`;

const cells = (page) => page.locator(`${EDITOR} td`);

async function tripleClick(page, html) {
  await page.goto(`/?seed=${encodeURIComponent(html)}`);
  await expect(cells(page).first()).toContainText('aa bb');
  await cells(page).first().click({ clickCount: 3 });
  // The editor learns of the selection a moment later.
  await page.waitForTimeout(300);
}

const GRID = table(['aa bb', 'c1'], ['c2', 'c3']);

for (const [name, html, keys, after] of [
  ['Delete', GRID, ['Delete'], ['', 'c1', 'c2', 'c3']],
  ['typing', GRID, ['Z', 'Y'], ['ZY', 'c1', 'c2', 'c3']],
  ['Delete in a row of two cells', table(['aa bb', 'c1']), ['Delete'], ['', 'c1']],
  [
    'Delete in a cell with a list',
    table(['<ul><li>aa bb</li></ul>', 'c1']),
    ['Delete'],
    ['', 'c1'],
  ],
]) {
  test(`${name} after a triple click changes that cell alone`, async ({ page }) => {
    await tripleClick(page, html);

    for (const key of keys) await page.keyboard.press(key);

    await expect(cells(page)).toHaveText(after);
    await expect(page.locator(`${EDITOR} > p`)).toHaveText(['zz']);
  });
}
