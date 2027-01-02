// cell-format-buttons.spec.js — with table cells selected, the format buttons say
// what the cells hold, and a press does the same to all of them (#396).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const table = (first, second) =>
  `<p>top</p><table><tbody><tr><td>${first}</td><td>${second}</td></tr></tbody></table>`;
const FORMATS = [
  ['Bold', 'b', 'bold'],
  ['Italic', 'i', 'italic'],
  ['Underline', 'u', 'underline'],
  ['Strikethrough', 's', 'strikethrough'],
  ['Inline Code', 'code', 'code'],
];
// Lexical's bit for each format
const BIT = { bold: 1, italic: 2, strikethrough: 4, underline: 8, code: 16 };

const cells = (page) => page.locator(`${EDITOR} table td, ${EDITOR} table th`);
const button = (page, name) =>
  page.getByRole('toolbar').first().getByRole('button', { name, exact: true });
// Whether each text in the table has the format
const formatted = (page, format) =>
  page.locator(EDITOR).evaluate((root, bit) => {
    const texts = (node) =>
      node.type === 'text' ? [Boolean(node.format & bit)] : (node.children ?? []).flatMap(texts);
    const { children } = root.__lexicalEditor.getEditorState().toJSON().root;
    return children.filter((node) => node.type === 'table').flatMap(texts);
  }, BIT[format]);

async function selectCells(page, content) {
  await page.goto(`/?seed=${encodeURIComponent(content)}`);
  await expect(page.locator(EDITOR)).toContainText('top');
  const middle = async (index) => {
    const box = await cells(page).nth(index).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  await page.mouse.move(...(await middle(0)));
  await page.mouse.down();
  await page.mouse.move(...(await middle(1)), { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(() =>
      page
        .locator(EDITOR)
        .evaluate((root) => 'gridKey' in (root.__lexicalEditor.getEditorState()._selection ?? {})),
    )
    .toBe(true);
}

for (const [name, tag, format] of FORMATS) {
  test(`${name}: pressed on cells that have it, and one press takes it away`, async ({ page }) => {
    await selectCells(page, table(`<${tag}>aa</${tag}>`, `<${tag}>bb</${tag}>`));
    await expect(button(page, name)).toHaveAttribute('aria-pressed', 'true');

    await button(page, name).click();

    await expect.poll(() => formatted(page, format)).toEqual([false, false]);
    await expect(button(page, name)).toHaveAttribute('aria-pressed', 'false');
  });

  test(`${name}: on mixed cells one press gives it to all, the next takes it`, async ({ page }) => {
    await selectCells(page, table(`<${tag}>aa</${tag}>`, 'bb'));
    await expect(button(page, name)).toHaveAttribute('aria-pressed', 'false');

    await button(page, name).click();
    await expect.poll(() => formatted(page, format)).toEqual([true, true]);
    await expect(button(page, name)).toHaveAttribute('aria-pressed', 'true');

    await button(page, name).click();
    await expect.poll(() => formatted(page, format)).toEqual([false, false]);
  });
}

test('the keyboard shortcut does the same, and one undo takes it back', async ({ page }) => {
  await selectCells(page, table('<b>aa</b>', 'bb'));

  await page.keyboard.press('ControlOrMeta+b');
  await expect.poll(() => formatted(page, 'bold')).toEqual([true, true]);

  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => formatted(page, 'bold')).toEqual([true, false]);
});
