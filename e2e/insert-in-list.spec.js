// insert-in-list.spec.js — a list with more content behind it keeps its order
// when it goes into a list: pasted, copied in the editor or dragged (#382).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const TARGET = '<ul><li>dst</li><li>zz</li></ul>';
const SUB_LIST = '<ul><li>aa<ul><li>bb</li></ul></li></ul>';

const CASES = [
  ['a list and a paragraph', '<ul><li>aa</li><li>bb</li></ul><p>cc</p>', 'aabbcc'],
  ['a list with a sub-item and a paragraph', `${SUB_LIST}<p>cc</p>`, 'aabbcc'],
  ['a list with a sub-item and a numbered list', `${SUB_LIST}<ol><li>cc</li></ol>`, 'aabbcc'],
  ['a list between two paragraphs', `<p>xx</p>${SUB_LIST}<p>yy</p>`, 'xxaabbyy'],
];

// The text of the document, in order.
const textOf = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const walk = (node) => node.text ?? (node.children ?? []).map(walk).join('');
    return walk(root.__lexicalEditor.getEditorState().toJSON().root);
  });

async function open(page, html) {
  await page.goto(`/?seed=${encodeURIComponent(html)}`);
  await expect(page.locator(EDITOR)).toContainText('zz');
}

// Lexical learns of a new caret a moment after the browser: wait until it has.
const caretKnownAfterDst = (page) =>
  expect
    .poll(() =>
      page.locator(EDITOR).evaluate((root) => {
        const editor = root.__lexicalEditor;
        const selection = editor.getEditorState()._selection;
        if (!selection?.isCollapsed?.()) return null;
        const { key, offset } = selection.anchor;
        return `${editor.getElementByKey(key)?.textContent} ${offset}`;
      }),
    )
    .toBe('dst 3');

async function caretAfterDst(page) {
  await page.locator(`${EDITOR} li`, { hasText: 'dst' }).click();
  await page.keyboard.press('End');
  await caretKnownAfterDst(page);
}

// Select everything before the "sep" line, and wait until Lexical knows.
async function selectSource(page) {
  const editor = page.locator(EDITOR);
  await editor.click();
  await editor.evaluate((root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode() && walker.currentNode.data !== 'sep') texts.push(walker.currentNode);
    const last = texts.at(-1);
    window.getSelection().setBaseAndExtent(texts[0], 0, last, last.length);
  });
  await expect
    .poll(() =>
      editor.evaluate(
        (root) => root.__lexicalEditor.getEditorState()._selection?.isCollapsed?.() ?? true,
      ),
    )
    .toBe(false);
}

for (const [name, source, words] of CASES) {
  const pasted = `dst${words}zz`;

  test(`pasted web content keeps its order: ${name}`, async ({ page }) => {
    await open(page, TARGET);
    await caretAfterDst(page);
    await page.locator(EDITOR).evaluate((editor, html) => {
      const data = new DataTransfer();
      data.setData('text/html', html);
      data.setData('text/plain', 'x');
      const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: data });
      editor.dispatchEvent(event);
    }, source);

    await expect.poll(() => textOf(page)).toBe(pasted);
  });

  test(`the editor's own copy keeps its order: ${name}`, async ({ page }) => {
    await open(page, `${source}<p>sep</p>${TARGET}`);
    await selectSource(page);
    await page.keyboard.press('ControlOrMeta+c');
    await caretAfterDst(page);
    await page.keyboard.press('ControlOrMeta+v');

    await expect.poll(() => textOf(page)).toBe(`${words}sep${pasted}`);
  });
}

// A drag inside the editor inserts through the same path.
test('dragged content keeps its order', async ({ page }) => {
  await open(page, `${CASES[1][1]}<p>sep</p>${TARGET}`);
  await selectSource(page);
  const from = await page.locator(`${EDITOR} li`, { hasText: 'bb' }).last().boundingBox();
  const to = await page.locator(`${EDITOR} li`, { hasText: 'dst' }).evaluate((item) => {
    const range = document.createRange();
    range.selectNodeContents(item);
    const box = range.getBoundingClientRect();
    return { x: box.x + box.width + 1, y: box.y + box.height / 2 };
  });
  await page.mouse.move(from.x + 5, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();

  await expect.poll(() => textOf(page)).toBe('sepdstaabbcczz');
});

// A cell or a heading in an item takes the blocks itself: a list stays whole.
for (const [name, block, tag] of [
  ['a table cell', '<table><tbody><tr><td>dst</td></tr></tbody></table>', 'td'],
  ['a heading', '<h2>dst</h2>', 'h2'],
]) {
  test(`a numbered list pasted into ${name} in an item stays one list`, async ({ page }) => {
    await open(page, `<ul><li>${block}</li><li>zz</li></ul>`);
    await page.locator(`${EDITOR} ${tag}`).click();
    await page.keyboard.press('End');
    await caretKnownAfterDst(page);
    await page.locator(EDITOR).evaluate((editor) => {
      const data = new DataTransfer();
      data.setData('text/html', '<ol><li>aa</li><li>bb</li></ol>');
      data.setData('text/plain', 'x');
      const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: data });
      editor.dispatchEvent(event);
    });

    await expect(page.locator(`${EDITOR} ol`)).toHaveCount(1);
    await expect(page.locator(`${EDITOR} ol > li`)).toHaveText(['aa', 'bb']);
  });
}
