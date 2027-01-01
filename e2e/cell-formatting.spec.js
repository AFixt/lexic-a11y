// cell-formatting.spec.js — the format controls work on selected table cells,
// and Clear Formatting takes alignment and indent away (#272).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const PAGE = '/?formats=textColor,highlightColor,align,indent,bold';
const TABLE =
  '<table><tbody><tr><td><p>h1</p></td><td><p>h2</p></td></tr>' +
  '<tr><td><p>c1</p></td><td><p>c2</p></td></tr></tbody></table><p>zz</p>';

const seeded = (html) => `${PAGE}&seed=${encodeURIComponent(html)}`;
const cellText = (page) => page.locator(`${EDITOR} td p`);

// Both cells of the first row, chosen with the keyboard.
const selectRow = async (page, html = TABLE) => {
  await page.goto(seeded(html));
  await page.locator(`${EDITOR} td`).first().click();
  for (const key of ['End', 'Shift+ArrowRight', 'Shift+ArrowRight']) {
    await page.keyboard.press(key);
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
  }
  await expect
    .poll(() =>
      page
        .locator(`${EDITOR} td`)
        .evaluateAll((all) => all.filter((cell) => cell.style.backgroundColor).length),
    )
    .toBe(2);
};

test('colour, alignment and indent apply to selected cells', async ({ page }) => {
  await selectRow(page);
  await page.getByRole('combobox', { name: 'Text colour' }).selectOption('#0747a6');
  await expect(page.locator(`${EDITOR} td span[style*="color"]`)).toHaveText(['h1', 'h2']);
  await page.getByRole('combobox', { name: 'Alignment' }).selectOption('center');
  await expect(cellText(page).nth(0)).toHaveCSS('text-align', 'center');
  await expect(cellText(page).nth(1)).toHaveCSS('text-align', 'center');
  await expect(cellText(page).nth(2)).not.toHaveCSS('text-align', 'center');
  await page.getByRole('button', { name: 'Increase indent' }).click();
  await expect(cellText(page).nth(1)).not.toHaveCSS('padding-inline-start', '0px');
  await expect(cellText(page).nth(2)).toHaveCSS('padding-inline-start', '0px');
});

test('Clear Formatting clears selected cells', async ({ page }) => {
  await selectRow(page);
  await page.getByRole('combobox', { name: 'Alignment' }).selectOption('center');
  await page.getByRole('button', { name: 'Bold', exact: true }).click();
  await expect(cellText(page).nth(1)).toHaveCSS('text-align', 'center');
  await page.getByRole('button', { name: 'Clear Formatting' }).click();
  await expect(cellText(page).nth(0)).not.toHaveCSS('text-align', 'center');
  await expect(cellText(page).nth(1)).not.toHaveCSS('text-align', 'center');
  await expect(page.locator(`${EDITOR} td strong, ${EDITOR} td b`)).toHaveCount(0);
  await expect(cellText(page)).toHaveText(['h1', 'h2', 'c1', 'c2']);
});

test('Clear Formatting takes alignment and indent away from a paragraph', async ({ page }) => {
  const html = '<p style="text-align: center; padding-inline-start: 40px;">one</p>';
  await page.goto(seeded(html));
  const paragraph = page.locator(`${EDITOR} p`);
  await expect(paragraph).toHaveCSS('text-align', 'center');
  await paragraph.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.getByRole('button', { name: 'Clear Formatting' }).click();
  await expect(paragraph).not.toHaveCSS('text-align', 'center');
  await expect(paragraph).toHaveCSS('padding-inline-start', '0px');
  await expect(paragraph).toHaveText('one');
});

test('Clear Formatting turns lists and code in selected cells into paragraphs', async ({
  page,
}) => {
  await page.goto(
    seeded(
      TABLE.replace('<p>h1</p>', '<ul><li>h1</li></ul>').replace('<p>c2</p>', '<pre>c2</pre>'),
    ),
  );
  // Drag over all four cells: Firefox does not extend from inside a list item.
  const cells = page.locator(`${EDITOR} td`);
  const from = await cells.first().boundingBox();
  const to = await cells.last().boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(100);
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect
    .poll(() => cells.evaluateAll((all) => all.filter((c) => c.style.backgroundColor).length))
    .toBe(4);
  await page.getByRole('button', { name: 'Clear Formatting' }).click();
  await expect(cellText(page)).toHaveText(['h1', 'h2', 'c1', 'c2']);
  await expect(page.locator(`${EDITOR} td ul, ${EDITOR} td code`)).toHaveCount(0);
});
