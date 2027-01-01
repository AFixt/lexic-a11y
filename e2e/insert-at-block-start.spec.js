// insert-at-block-start.spec.js — blocks that go in front of a heading or a
// quote keep their formatting, and the heading or quote stays one (#383).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const BLOCKS = '<p><strong>bold</strong> text</p><ul><li>item</li></ul>';
const PASTED = 'paragraph[*bold*| text] ul[listitem[item]]';
const TARGETS = [
  ['a heading', '<h2>Title</h2>', 'h2', 'h2[Title]'],
  ['a quote', '<blockquote>Title</blockquote>', 'blockquote', 'quote[Title]'],
];

// The document's blocks: bold text has stars.
const shapeOf = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const shape = (node) => {
      if (node.type === 'text') return node.format % 2 ? `*${node.text}*` : node.text;
      return `${node.tag ?? node.type}[${node.children.map(shape).join('|')}]`;
    };
    return root.__lexicalEditor.getEditorState().toJSON().root.children.map(shape).join(' ');
  });

// Lexical learns of a new caret a moment after the browser: wait until it has.
const caretKnownAtStart = (page) =>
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
    .toBe('Title 0');

async function open(page, html) {
  await page.goto(`/?seed=${encodeURIComponent(html)}`);
  await expect(page.locator(EDITOR)).toContainText('Title');
}

// A paste of web content.
const paste = (page, html) =>
  page.locator(EDITOR).evaluate((editor, value) => {
    const data = new DataTransfer();
    data.setData('text/html', value);
    data.setData('text/plain', 'x');
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: data });
    editor.dispatchEvent(event);
  }, html);

// Select the first `length` letters of "Title", and wait until Lexical knows.
async function selectFromStart(page, length) {
  const editor = page.locator(EDITOR);
  await editor.click();
  await editor.evaluate((root, count) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode() && walker.currentNode.data !== 'Title');
    window.getSelection().setBaseAndExtent(walker.currentNode, 0, walker.currentNode, count);
  }, length);
  await expect
    .poll(() =>
      editor.evaluate((root) => {
        const selection = root.__lexicalEditor.getEditorState()._selection;
        return selection && Math.abs(selection.focus.offset - selection.anchor.offset);
      }),
    )
    .toBe(length);
}

for (const [name, html, tag, target] of TARGETS) {
  test(`pasted web content goes in front of ${name}`, async ({ page }) => {
    await open(page, html);
    await page.locator(`${EDITOR} ${tag}`).click();
    await page.keyboard.press('Home');
    await caretKnownAtStart(page);
    await paste(page, BLOCKS);

    await expect.poll(() => shapeOf(page)).toBe(`${PASTED} ${target}`);
  });

  test(`a paste over the first letters of ${name} keeps the rest in it`, async ({ page }) => {
    await open(page, html);
    await selectFromStart(page, 2);
    await paste(page, BLOCKS);

    await expect.poll(() => shapeOf(page)).toBe(`${PASTED} ${target.replace('Title', 'tle')}`);
  });

  test(`dragged content goes in front of ${name}`, async ({ page }) => {
    await open(page, `<p><strong>bold</strong></p><ul><li>item</li></ul><p>sep</p>${html}`);
    const editor = page.locator(EDITOR);
    await editor.click();
    await editor.evaluate((root) => {
      const from = root.querySelector('strong').firstChild ?? root.querySelector('strong');
      const to = root.querySelector('li span').firstChild;
      window.getSelection().setBaseAndExtent(from, 0, to, to.length);
    });
    await expect
      .poll(() =>
        editor.evaluate(
          (root) => root.__lexicalEditor.getEditorState()._selection?.isCollapsed?.() ?? true,
        ),
      )
      .toBe(false);
    const from = await editor.locator('li').boundingBox();
    const to = await editor.locator(tag).evaluate((block) => {
      const range = document.createRange();
      range.selectNodeContents(block);
      const box = range.getBoundingClientRect();
      return { x: box.x + 1, y: box.y + box.height / 2 };
    });
    await page.mouse.move(from.x + 5, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 10 });
    await page.mouse.up();

    // The empty line is what the moved content left.
    await expect
      .poll(() => shapeOf(page))
      .toBe(`paragraph[] paragraph[sep] paragraph[*bold*] ul[listitem[item]] ${target}`);
  });
}

// The caret's own block is the paragraph, not the quote around it.
test('a paste at the start of a paragraph in a quote stays in the quote', async ({ page }) => {
  await open(page, '<blockquote><p>Title</p><p>two</p></blockquote>');
  await page.locator(`${EDITOR} blockquote p`, { hasText: 'Title' }).click();
  await page.keyboard.press('Home');
  await caretKnownAtStart(page);
  await paste(page, BLOCKS);

  await expect.poll(() => shapeOf(page)).toMatch(/^quote\[.*\*bold\*.*item.*Title.*two.*\]$/);
});
