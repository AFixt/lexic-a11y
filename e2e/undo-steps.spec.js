// undo-steps.spec.js — Enter, and a table that goes away, are undo steps of
// their own, also where Lexical's history would join them to the one before (#418).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const LINK = '<a href="https://example.com/">lnk</a>';
const TABLE = '<table><tbody><tr><td>c1</td><td>c2</td></tr></tbody></table>';

const shapeOf = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const shape = (node) =>
      node.type === 'text'
        ? node.text
        : `${node.type}[${(node.children ?? []).map(shape).join('|')}]`;
    return root.__lexicalEditor.getEditorState().toJSON().root.children.map(shape).join(' ');
  });

const settle = (page) =>
  page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );

async function open(page, content) {
  await page.goto(`/?seed=${encodeURIComponent(content)}`);
  await expect(page.locator(EDITOR)).toContainText('aa');
}

// The caret behind `aa`, in front of the link
async function caretBeforeLink(page) {
  await page.getByText('aa', { exact: true }).first().click();
  await page.keyboard.press('End');
  await settle(page);
  await page.keyboard.press('Home');
  await settle(page);
  for (const key of ['ArrowRight', 'ArrowRight']) {
    await page.keyboard.press(key);
    await settle(page);
  }
}

for (const [place, content] of [
  ['a paragraph', `<p>aa${LINK}</p>`],
  ['a heading', `<h2>aa${LINK}</h2>`],
  ['a list item', `<ul><li>aa${LINK}</li></ul>`],
  ['a quote', `<blockquote>aa${LINK}</blockquote>`],
  ['a table cell', `<table><tbody><tr><td>aa${LINK}</td><td>zz</td></tr></tbody></table>`],
]) {
  test(`one undo takes back Enter in front of a link in ${place}`, async ({ page }) => {
    await open(page, content);
    await caretBeforeLink(page);
    const loaded = await shapeOf(page);

    await page.keyboard.press('Enter');
    await expect.poll(() => shapeOf(page)).not.toBe(loaded);
    await page.keyboard.press('ControlOrMeta+z');

    await expect.poll(() => shapeOf(page)).toBe(loaded);
  });
}

test('one undo after Enter keeps what was typed before it', async ({ page }) => {
  await open(page, `<p>aa${LINK}</p>`);
  await caretBeforeLink(page);
  await page.keyboard.type('zz');
  await expect.poll(() => shapeOf(page)).toContain('aazz');
  const typed = await shapeOf(page);
  await page.waitForTimeout(1300);

  await page.keyboard.press('Enter');
  await expect.poll(() => shapeOf(page)).not.toBe(typed);
  await page.keyboard.press('ControlOrMeta+z');

  await expect.poll(() => shapeOf(page)).toBe(typed);
});

for (const [place, content] of [
  ['a list item, in front of a link', `<ul><li>aa${TABLE}${LINK}</li></ul>`],
  ['a list item with another behind it', `<ul><li>aa${TABLE}</li><li>cc</li></ul>`],
  ['a quote', `<blockquote>aa${TABLE}${LINK}</blockquote>`],
]) {
  test(`one undo brings back a table deleted from ${place}`, async ({ page }) => {
    await open(page, content);
    const cells = page.locator(`${EDITOR} td`);
    const loaded = await shapeOf(page);
    const middle = async (index) => {
      const box = await cells.nth(index).boundingBox();
      return [box.x + box.width / 2, box.y + box.height / 2];
    };
    await page.mouse.move(...(await middle(0)));
    await page.mouse.down();
    await page.mouse.move(...(await middle(1)), { steps: 5 });
    await page.mouse.up();
    await settle(page);

    await page.keyboard.press('Delete');
    await expect(cells).toHaveCount(0);
    await page.keyboard.press('ControlOrMeta+z');

    await expect.poll(() => shapeOf(page)).toBe(loaded);
  });
}

// Typing is still joined: a word is one step.
for (const [place, content] of [
  ['in a line with text', '<p>aa</p>'],
  ['on a new empty line', '<p>aa</p><p></p>'],
]) {
  test(`one undo takes back a typed word ${place}`, async ({ page }) => {
    await open(page, content);
    await page.locator(`${EDITOR} p`).last().click();
    await page.keyboard.press('End');
    await settle(page);
    const loaded = await shapeOf(page);

    await page.keyboard.type('word');
    await expect.poll(() => shapeOf(page)).toContain('word');
    await page.keyboard.press('ControlOrMeta+z');

    await expect.poll(() => shapeOf(page)).toBe(loaded);
  });
}

test('one undo brings back a table cut from a list item', async ({ page }) => {
  await open(page, `<ul><li>aa${TABLE}${LINK}</li></ul>`);
  const cells = page.locator(`${EDITOR} td`);
  const loaded = await shapeOf(page);
  const first = await cells.nth(0).boundingBox();
  const last = await cells.nth(1).boundingBox();
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(last.x + last.width / 2, last.y + last.height / 2, { steps: 5 });
  await page.mouse.up();
  await settle(page);

  await page.keyboard.press('ControlOrMeta+x');
  await expect(cells).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+z');

  await expect.poll(() => shapeOf(page)).toBe(loaded);
});
