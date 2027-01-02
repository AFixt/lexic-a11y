// empty-cell.spec.js — a table cell that stored HTML left empty holds a line,
// as a cell of the editor's own output does (#388).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const row = (cell) => `<table><tbody><tr>${cell}<td>abcd</td></tr></tbody></table>`;

// The first row's cells, each as its blocks.
const cellsOf = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const shape = (node) => {
      if (node.type === 'text') return node.text;
      if (node.type === 'horizontalrule') return 'rule';
      return `${node.tag ?? node.type}[${node.children.map(shape).join('|')}]`;
    };
    const [table] = root.__lexicalEditor.getEditorState().toJSON().root.children;
    return table.children[0].children.map((cell) => cell.children.map(shape).join(' '));
  });

async function clickEmptyCell(page, cell = '<td></td>') {
  await page.goto(`/?seed=${encodeURIComponent(row(cell))}`);
  await page.locator(`${EDITOR} td, ${EDITOR} th`).first().click();
  await expect
    .poll(() =>
      page
        .locator(EDITOR)
        .evaluate((root) => root.__lexicalEditor.getEditorState()._selection?.isCollapsed?.()),
    )
    .toBe(true);
}

const paste = (page, html) =>
  page.locator(EDITOR).evaluate((editor, data) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/html', data);
    clipboardData.setData('text/plain', 'x');
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: clipboardData });
    editor.dispatchEvent(event);
  }, html);

// Each way to leave a cell without a block.
for (const cell of ['<td></td>', '<th></th>', '<td> </td>', '<td><script></script></td>']) {
  test(`typing in a loaded ${cell} goes into a paragraph`, async ({ page }) => {
    await clickEmptyCell(page, cell);

    await page.keyboard.type('Q');

    await expect.poll(() => cellsOf(page)).toEqual(['paragraph[Q]', 'paragraph[abcd]']);
  });
}

test('Enter in a loaded empty cell gives a second line', async ({ page }) => {
  await clickEmptyCell(page);

  await page.keyboard.press('Enter');
  await page.keyboard.type('Q');

  await expect.poll(() => cellsOf(page)).toEqual(['paragraph[] paragraph[Q]', 'paragraph[abcd]']);
});

test('the list button in a loaded empty cell keeps the cell', async ({ page }) => {
  await clickEmptyCell(page);

  await page.getByRole('button', { name: 'Bullet List' }).click();
  await page.keyboard.type('Q');

  await expect.poll(() => cellsOf(page)).toEqual(['ul[listitem[Q]]', 'paragraph[abcd]']);
});

for (const [name, html, cell] of [
  ['a word', '<b>word</b>', /^paragraph\[word\]$/],
  ['two paragraphs', '<p>one</p><p>two</p>', /one.*two/],
  ['a list', '<ul><li>one</li></ul>', /ul\[listitem\[one\]\]/],
]) {
  test(`${name} pasted into a loaded empty cell arrives there`, async ({ page }) => {
    await clickEmptyCell(page);

    await paste(page, html);

    await expect.poll(async () => (await cellsOf(page))[0]).toMatch(cell);
    await expect.poll(async () => (await cellsOf(page))[1]).toBe('paragraph[abcd]');
  });
}

test('a rule in a loaded empty cell stands between its lines', async ({ page }) => {
  await clickEmptyCell(page);

  await page.getByRole('button', { name: 'Insert Horizontal Rule' }).click();
  await page.keyboard.type('Q');

  await expect
    .poll(() => cellsOf(page))
    .toEqual(['paragraph[] rule paragraph[Q]', 'paragraph[abcd]']);
});
