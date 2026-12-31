// own-clipboard.spec.js — images and tables survive cut and paste inside the
// editor, and content from elsewhere is still filtered (#282). Real clipboard.
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const text = (value) => ({ type: 'text', version: 1, text: value });
const block = (type, children, more) => ({ type, version: 1, children, ...more });
const cell = (value, headerState) =>
  block('tablecell', [block('paragraph', [text(value)])], { headerState });
const STATE = {
  root: block('root', [
    block('paragraph', [
      text('before '),
      { type: 'image', version: 1, src: 'data:,', alt: 'Chart', decorative: false },
    ]),
    block('table', [
      block('tablerow', [cell('Name', 1), cell('Sales', 1)]),
      block('tablerow', [cell('North', 0), cell('12', 0)]),
    ]),
    block('paragraph', [text('after')]),
  ]),
};

// Loaded as editor state: WebKit cannot load an image from initial HTML (#219).
async function load(page) {
  await page.goto('/');
  const editor = page.locator(EDITOR);
  await expect(editor).toBeVisible();
  await editor.evaluate((root, value) => {
    const lexical = root.__lexicalEditor;
    lexical.setEditorState(lexical.parseEditorState(value));
  }, STATE);
}

const counts = (page) =>
  page.locator(EDITOR).evaluate((root) => ({
    images: root.querySelectorAll('img[alt="Chart"]').length,
    tables: root.querySelectorAll('table').length,
    headers: root.querySelectorAll('th').length,
  }));

const selectAll = async (page) => {
  await page.locator(`${EDITOR} p`).last().click();
  await page.keyboard.press('Control+a');
};

// Collapse the selection, and wait until Lexical knows.
async function caretAtEnd(page) {
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() =>
      page
        .locator(EDITOR)
        .evaluate((root) => root.__lexicalEditor.getEditorState()._selection?.isCollapsed?.()),
    )
    .toBe(true);
}

test('cut and paste keeps the image, the table and its header cells', async ({ page }) => {
  await load(page);
  await selectAll(page);
  await page.keyboard.press('Control+x');
  await expect(page.locator(`${EDITOR} table`)).toHaveCount(0);
  await page.keyboard.press('Control+v');
  await expect.poll(() => counts(page)).toEqual({ images: 1, tables: 1, headers: 2 });
});

test('copy and paste keeps them too', async ({ page }) => {
  await load(page);
  await selectAll(page);
  await page.keyboard.press('Control+c');
  await caretAtEnd(page);
  await page.keyboard.press('Control+v');
  await expect.poll(() => counts(page)).toEqual({ images: 2, tables: 2, headers: 4 });
});

// As Windows hands it back, without Lexical's format.
test('own HTML that the system wrapped still brings the image and table', async ({ page }) => {
  await load(page);
  await selectAll(page);
  await page.evaluate(() => {
    document.addEventListener(
      'copy',
      (event) => (window.copied = event.clipboardData.getData('text/html')),
      { once: true },
    );
  });
  await page.keyboard.press('Control+c');
  await caretAtEnd(page);
  await page.locator(EDITOR).evaluate((root) => {
    const data = new DataTransfer();
    const html = `<html><body><!--StartFragment-->${window.copied}<!--EndFragment--></body></html>`;
    data.setData('text/html', html);
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: data });
    root.dispatchEvent(event);
  });
  await expect.poll(() => counts(page)).toEqual({ images: 2, tables: 2, headers: 4 });
});

test('clipboard content from elsewhere is still filtered', async ({ page }) => {
  await load(page);
  await selectAll(page);
  await page.keyboard.press('Control+c');
  await caretAtEnd(page);
  // Another page writes the same types, with its own content.
  await page.locator(EDITOR).evaluate((root) => {
    const data = new DataTransfer();
    const node = { type: 'image', version: 1, src: 'data:,', alt: 'Chart', decorative: false };
    data.setData(
      'application/x-lexical-editor',
      JSON.stringify({ namespace: root.__lexicalEditor._config.namespace, nodes: [node] }),
    );
    data.setData('text/html', '<p>elsewhere</p>');
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: data });
    root.dispatchEvent(event);
  });
  await expect(page.locator(EDITOR)).toContainText('elsewhere');
  expect((await counts(page)).images).toBe(1);
});
