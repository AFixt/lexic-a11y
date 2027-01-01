// copy-cells.spec.js — copy and cut of selected table cells give those cells and
// no others (#324). Real keys and the real clipboard, in all three engines.
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const TABLE =
  '<p>top</p><table><tbody><tr><td>a1</td><td>a two</td><td>a3</td></tr>' +
  '<tr><td>b1</td><td><a href="https://example.com/">x y</a></td><td>b3</td></tr></tbody></table>' +
  '<p>end</p>';
const ALL = ['a1', 'a two', 'a3', 'b1', 'x y', 'b3'];

const cells = (page) => page.locator(`${EDITOR} td`);

// Drag the mouse from one cell to another.
async function select(page, from, to) {
  await page.goto(`/?seed=${encodeURIComponent(TABLE)}`);
  await expect(cells(page)).toHaveCount(6);
  const middle = async (index) => {
    const { x, y, width, height } = await cells(page).nth(index).boundingBox();
    return [x + width / 2, y + height / 2];
  };
  await page.mouse.move(...(await middle(from)));
  await page.mouse.down();
  await page.mouse.move(...(await middle(to)), { steps: 10 });
  await page.mouse.up();
  await expect
    .poll(() => cells(page).evaluateAll((all) => all.filter((c) => c.style.backgroundColor).length))
    .toBeGreaterThan(1);
}

// What a plain text field gets from the clipboard.
async function pasted(page) {
  await page.evaluate(() => {
    const field = document.createElement('textarea');
    field.id = 'plain';
    document.body.append(field);
    field.focus();
  });
  await page.keyboard.press('ControlOrMeta+v');
  return page.locator('#plain').inputValue();
}

for (const [name, from, to, text, left] of [
  ['a row', 0, 2, 'a1\ta two\ta3', ['', '', '', 'b1', 'x y', 'b3']],
  ['a column', 0, 3, 'a1\nb1', ['', 'a two', 'a3', '', 'x y', 'b3']],
  ['a block with a link', 1, 5, 'a two\ta3\nx y\tb3', ['a1', '', '', 'b1', '', '']],
]) {
  test(`copy of ${name}`, async ({ page }) => {
    await select(page, from, to);
    await page.keyboard.press('ControlOrMeta+c');
    await expect(cells(page)).toHaveText(ALL);
    expect(await pasted(page)).toBe(text);
  });

  test(`cut of ${name}, then Undo`, async ({ page }) => {
    await select(page, from, to);
    await page.keyboard.press('ControlOrMeta+x');
    await expect(cells(page)).toHaveText(left);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(cells(page)).toHaveText(ALL);
    expect(await pasted(page)).toBe(text);
  });
}
