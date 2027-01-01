// insert-beside-rule.spec.js — an arrow key from a selected rule can leave the
// caret on a cell, on a list item or on the root. What the toolbar inserts or
// changes there leaves the rest as it was, and one undo takes it back (#390,
// #413).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';

const document_ = (block) => `<p>top</p>${block}<p>end</p>`;
const CONTENT = {
  'a cell': document_('<table><tbody><tr><td><hr></td><td>zz</td></tr></tbody></table>'),
  'a list item': document_('<ul><li><hr></li></ul>'),
};

const stateOf = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const shape = (node) => {
      if (node.type === 'text') return node.text;
      if (node.type === 'horizontalrule') return 'rule';
      return `${node.type}[${(node.children ?? []).map(shape).join('|')}]`;
    };
    return root.__lexicalEditor.getEditorState().toJSON().root.children.map(shape).join(' ');
  });

// A table holds rows, a row cells and a list items; no heading or quote holds one.
const isSound = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const CHILD = { table: 'tablerow', tablerow: 'tablecell', list: 'listitem' };
    const sound = (node) =>
      (node.children ?? []).every(
        (child) =>
          (!CHILD[node.type] || child.type === CHILD[node.type]) &&
          (!['heading', 'quote'].includes(node.type) || child.type !== 'listitem') &&
          sound(child),
      );
    return sound(root.__lexicalEditor.getEditorState().toJSON().root);
  });

const selected = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const selection = root.__lexicalEditor.getEditorState()._selection;
    return selection?.anchor ? 'caret' : selection?._nodes ? 'node' : 'none';
  });

const button = (page, name) => page.getByRole('toolbar').first().getByRole('button', { name });

async function insertFromDialog(page, opener, fields) {
  await button(page, opener).click();
  const dialog = page.getByRole('dialog');
  for (const [id, value] of fields) await dialog.locator(id).fill(value);
  await dialog.locator('.insert-button').click();
  await expect(dialog).toBeHidden();
}

const ACTIONS = {
  'image': (page) =>
    insertFromDialog(page, 'Insert Image', [
      ['#image-url', 'https://example.com/a.png'],
      ['#image-alt', 'A'],
    ]),
  'link': (page) =>
    insertFromDialog(page, 'Insert Link', [
      ['#link-url', 'https://example.com/'],
      ['#link-text', 'LL'],
    ]),
  'bulleted list': (page) => button(page, /bullet/i).click(),
  'numbered list': (page) => button(page, /number/i).click(),
  'heading': (page) => button(page, 'H1').click(),
  'quote': (page) => button(page, /quote/i).click(),
};

// Lexical took 1 off the caret's offset there, and what was typed went to the end.
for (const [place, html] of Object.entries(CONTENT)) {
  test(`typing after ArrowUp from a rule in ${place} goes where the caret is`, async ({ page }) => {
    await page.goto(`/?seed=${encodeURIComponent(html)}`);
    await expect(page.locator(EDITOR)).toContainText('end');
    await page.locator(`${EDITOR} hr`).click();
    await expect.poll(() => selected(page)).toBe('node');
    await page.keyboard.press('ArrowUp');
    await expect.poll(() => selected(page)).toBe('caret');

    await page.keyboard.type('Q');

    await expect.poll(() => stateOf(page)).toContain('Q');
    const state = await stateOf(page);
    expect(state.indexOf('Q')).toBeLessThan(state.indexOf('rule'));
  });
}

for (const [place, html] of Object.entries(CONTENT)) {
  for (const arrow of ['ArrowUp', 'ArrowLeft']) {
    for (const [name, act] of Object.entries(ACTIONS)) {
      test(`${name} after ${arrow} from a rule in ${place} keeps the content`, async ({ page }) => {
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(`/?seed=${encodeURIComponent(html)}`);
        await expect(page.locator(EDITOR)).toContainText('end');
        const loaded = await stateOf(page);
        await page.locator(`${EDITOR} hr`).click();
        await expect.poll(() => selected(page)).toBe('node');
        await page.keyboard.press(arrow);
        await expect.poll(() => selected(page)).toBe('caret');

        await act(page);

        await expect.poll(() => stateOf(page)).not.toBe(loaded);
        const changed = await stateOf(page);
        for (const kept of ['top', 'rule', 'end']) expect(changed).toContain(kept);
        expect(await isSound(page)).toBe(true);
        await page.locator(EDITOR).focus();
        await page.keyboard.press('ControlOrMeta+z');
        await expect.poll(() => stateOf(page)).toBe(loaded);
        expect(errors).toEqual([]);
      });
    }
  }
}
