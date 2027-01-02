// copy-cells-once.spec.js — copied table cells give each text once, also with a
// table inside a cell and with merged cells (#403).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';

const table = (...rows) =>
  `<table><tbody>${rows.map((cells) => `<tr>${cells}</tr>`).join('')}</tbody></table>`;
const td = (content) => `<td>${content}</td>`;

// Drag from the cell of `from` to the cell of `to`, copy, and read the clipboard.
async function copyOver(page, content, from, to) {
  await page.goto(`/?seed=${encodeURIComponent(content)}`);
  const middle = async (text) => {
    const box = await page.locator(EDITOR).getByText(text, { exact: true }).first().boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  await page.mouse.move(...(await middle(from)));
  await page.mouse.down();
  await page.mouse.move(...(await middle(to)), { steps: 5 });
  await page.mouse.up();
  await page.evaluate(() => {
    window.copied = null;
    // After the editor's own listener has filled it.
    document.addEventListener('copy', (event) => {
      window.copied = event.clipboardData.getData('text/plain');
    });
  });
  await page.keyboard.press('ControlOrMeta+c');
  await expect.poll(() => page.evaluate(() => window.copied)).not.toBeNull();
  return page.evaluate(() => window.copied);
}

for (const [what, content, plain] of [
  [
    'with a table in the first cell',
    table(td(`A${table(td('in1') + td('in2'))}`) + td('B')),
    'A in1 in2\tB',
  ],
  [
    'with a table of two rows in it',
    table(td(`A${table(td('x1'), td('x2'))}`) + td('B')),
    'A x1 x2\tB',
  ],
  [
    'with a table in the last cell',
    table(td('A') + td(`B${table(td('in1') + td('in2'))}`)),
    'A\tB in1 in2',
  ],
  [
    'with a merged cell',
    table('<td colspan="2">A</td>' + td('B'), td('C') + td('D') + td('E')),
    null,
  ],
]) {
  test(`cells ${what} are copied with each text once`, async ({ page }) => {
    const to = what === 'with a merged cell' ? 'E' : 'B';
    const copied = await copyOver(page, content, 'A', to);

    if (plain) expect(copied).toBe(plain);
    else expect(copied.replace(/\s+/g, '')).toBe('ABCDE');
  });
}
