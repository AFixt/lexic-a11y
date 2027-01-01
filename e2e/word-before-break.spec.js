// word-before-break.spec.js — a double-clicked word before a line break can be
// deleted and replaced (#304). Runs in all three engines.
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';

// The blocks as text, with `|` for a line break.
const blocks = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const text = (node) => {
      if (node.type === 'linebreak') return '|';
      return node.text ?? node.children?.map(text).join('') ?? '';
    };
    const list = root.__lexicalEditor.getEditorState().toJSON().root.children;
    return list.map(text);
  });

// The editor's selection, which it learns of a moment after the browser.
const selected = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const selection = root.__lexicalEditor.getEditorState()._selection;
    if (!selection?.focus) return null;
    const { anchor, focus } = selection;
    return { sameNode: anchor.key === focus.key, length: focus.offset - anchor.offset };
  });

async function select(page, html, word) {
  await page.goto(`/?seed=${encodeURIComponent(html)}`);
  await expect(page.locator(EDITOR)).toContainText(word);
  const at = await page.locator(EDITOR).evaluate((root, text) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const start = walker.currentNode.data.indexOf(text);
      if (start >= 0) {
        const range = document.createRange();
        range.setStart(walker.currentNode, start);
        range.setEnd(walker.currentNode, start + text.length);
        const { x, y, width, height } = range.getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2 };
      }
    }
    throw new Error(`no ${text}`);
  }, word);
  await page.mouse.dblclick(at.x, at.y);
  // The word, or more than its text node: it ends behind it in Firefox.
  await expect
    .poll(async () => {
      const now = await selected(page);
      return Boolean(now) && (!now.sameNode || now.length !== 0);
    })
    .toBe(true);
}

const TEXT = '<p>one two<br>three</p>';

for (const [name, html, keys, after] of [
  ['Delete', TEXT, ['Delete'], ['one |three']],
  ['cut', TEXT, ['ControlOrMeta+x'], ['one |three']],
  ['typing', TEXT, ['Z', 'Y'], ['one ZY|three']],
  ['Enter', TEXT, ['Enter'], ['one ', '|three']],
  ['Delete on the only word of a line', '<p>two<br>x</p>', ['Delete'], ['|x']],
  ['Delete on a bold word', '<p>one <strong>two</strong><br>x</p>', ['Delete'], ['one |x']],
  ['Delete in a list item', '<ul><li>one two<br>x</li></ul>', ['Delete'], ['one |x']],
]) {
  test(`${name} takes the word before a line break`, async ({ page }) => {
    await select(page, html, 'two');

    for (const key of keys) await page.keyboard.press(key);

    await expect.poll(async () => (await blocks(page)).join('/')).toBe(after.join('/'));
  });
}

test('Delete empties the last cell after a selection that ends past the table', async ({
  page,
}) => {
  const html = '<table><tbody><tr><td>c0</td><td>aa bb</td></tr></tbody></table><p>zz</p>';
  await page.goto(`/?seed=${encodeURIComponent(html)}`);
  const cell = page.locator(`${EDITOR} td`).nth(1);
  await cell.click();
  await page.keyboard.press('Home');
  await expect.poll(() => selected(page)).toEqual({ sameNode: true, length: 0 });
  await page.keyboard.press('Shift+End');
  await expect.poll(() => selected(page)).toEqual({ sameNode: true, length: 5 });
  await page.keyboard.press('Shift+ArrowRight');

  await page.keyboard.press('Delete');

  await expect(cell).toHaveText('');
  await expect(page.locator(`${EDITOR} > p`)).toHaveText(['zz']);
});
