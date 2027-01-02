// empty-list.spec.js — stored HTML with a list without items, or a rule in a
// cell, loads as something that Enter and typing work in (#390).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';

const shapeOf = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const shape = (node) => {
      if (node.type === 'text') return node.text;
      if (node.type === 'horizontalrule') return 'rule';
      if (node.type === 'linebreak') return 'br';
      return `${node.tag ?? node.type}[${node.children.map(shape).join('|')}]`;
    };
    return root.__lexicalEditor.getEditorState().toJSON().root.children.map(shape).join(' ');
  });

const load = async (page, html) => {
  await page.goto(`/?seed=${encodeURIComponent(html)}`);
  await expect(page.locator(EDITOR)).toContainText('abcd');
};

const row = (cell) => `<table><tbody><tr><td>${cell}</td><td>abcd</td></tr></tbody></table>`;

for (const [html, shape] of [
  ['<p>abcd</p><ul></ul>', 'paragraph[abcd]'],
  ['<p>abcd</p><ol> </ol><p>end</p>', 'paragraph[abcd] paragraph[end]'],
  ['<ul><li>abcd<ul></ul></li></ul>', 'ul[listitem[abcd]]'],
  ['<ul><li>abcd</li><ul></ul></ul>', 'ul[listitem[abcd]]'],
  ['<ul><li></li></ul><p>abcd</p>', 'ul[listitem[]] paragraph[abcd]'],
]) {
  test(`${html} loads without an empty list`, async ({ page }) => {
    await load(page, html);

    await expect.poll(() => shapeOf(page)).toBe(shape);
  });
}

// A list that was all there was leaves the empty line of a new editor.
test('a lone empty list loads as an empty line that takes typing', async ({ page }) => {
  await page.goto(`/?seed=${encodeURIComponent('<ul></ul>')}`);
  await page.locator(EDITOR).click();
  await page.keyboard.press('Enter');
  await page.keyboard.type('Q');

  await expect.poll(() => shapeOf(page)).toBe('paragraph[] paragraph[Q]');
});

for (const [cell, typed] of [
  ['<ul></ul>', 'table[tablerow[tablecell[paragraph[]|paragraph[Q]]|tablecell[paragraph[abcd]]]]'],
  ['<hr>', 'table[tablerow[tablecell[rule|paragraph[]|paragraph[Q]]|tablecell[paragraph[abcd]]]]'],
]) {
  test(`Enter works in a loaded cell that holds ${cell}`, async ({ page }) => {
    await load(page, row(cell));
    await page.locator(`${EDITOR} td p`).first().click();
    await expect
      .poll(() =>
        page
          .locator(EDITOR)
          .evaluate((root) => root.__lexicalEditor.getEditorState()._selection?.isCollapsed?.()),
      )
      .toBe(true);

    await page.keyboard.press('Enter');
    await page.keyboard.type('Q');

    await expect.poll(() => shapeOf(page)).toBe(typed);
  });
}

test('a rule between two lines of a loaded cell stands between paragraphs', async ({ page }) => {
  await load(page, row('abcd<hr>efgh'));

  await expect
    .poll(() => shapeOf(page))
    .toBe(
      'table[tablerow[tablecell[paragraph[abcd]|rule|paragraph[efgh]]|tablecell[paragraph[abcd]]]]',
    );
});

// What Lexical holds as the selection: a caret, or a selected node.
const selected = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const selection = root.__lexicalEditor.getEditorState()._selection;
    return selection?.anchor ? 'caret' : selection?._nodes ? 'node' : 'none';
  });

// The type of the node that Lexical has the caret in.
const caretNode = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const state = root.__lexicalEditor.getEditorState();
    return state._nodeMap.get(state._selection?.anchor?.key)?.getType();
  });

// Select the first rule, as a click on it does, and leave it with an arrow key.
// Lexical learns of each a moment later than the browser.
async function leaveRule(page, arrow) {
  await page.locator(`${EDITOR} hr`).first().click();
  await expect.poll(() => selected(page)).toBe('node');
  await page.keyboard.press(arrow);
  await expect.poll(() => selected(page)).toBe('caret');
}

// The content without the line that was typed, which browsers put above it or
// below it: in a list, as an item in front (#419).
const withoutTyped = async (page) =>
  (await shapeOf(page)).replace(/paragraph\[Q\][ |]|[ |]paragraph\[Q\]|listitem\[Q\]\|/, '');

// An arrow key then leaves the caret where Lexical has no block to split: Enter
// froze the page, or replaced all of the content.
for (const [html, kept] of [
  ['<ul><li><hr></li></ul><p>abcd</p>', 'ul[listitem[rule]] paragraph[abcd]'],
  ['<h2><hr></h2><p>abcd</p>', 'h2[rule] paragraph[abcd]'],
  [row('<hr>'), 'table[tablerow[tablecell[rule|paragraph[]]|tablecell[paragraph[abcd]]]]'],
]) {
  for (const [arrow, key] of [
    ['ArrowUp', 'Enter'],
    ['ArrowUp', 'Shift+Enter'],
    ['ArrowLeft', 'Enter'],
    ['ArrowLeft', 'Shift+Enter'],
  ]) {
    test(`${arrow} from a selected rule, then ${key}, keeps ${html}`, async ({ page }) => {
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await load(page, html);
      await leaveRule(page, arrow);

      await page.keyboard.press(key);
      await page.keyboard.type('Q');

      await expect.poll(() => shapeOf(page)).toContain('Q');
      await expect.poll(() => withoutTyped(page)).toContain(kept);
      expect(errors).toEqual([]);
    });
  }
}

// A table holds rows only, and a row cells only.
const tablesAreSound = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const sound = (node) =>
      (node.type !== 'table' || node.children.every((child) => child.type === 'tablerow')) &&
      (node.type !== 'tablerow' || node.children.every((child) => child.type === 'tablecell')) &&
      (node.children ?? []).every(sound);
    return sound(root.__lexicalEditor.getEditorState().toJSON().root);
  });

// Where an arrow key from a rule leaves the caret differs by browser: on the
// table, on the cell, or before the start of a line. Each must take the keys.
for (const cell of ['<p>aa</p><hr>', '<hr><hr>']) {
  for (const arrow of ['ArrowDown', 'ArrowRight']) {
    for (const key of ['Enter', 'Shift+Enter']) {
      test(`${arrow} then ${key} at a rule of a cell with ${cell} keeps the table`, async ({
        page,
      }) => {
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await load(page, row(cell));
        const loaded = await shapeOf(page);
        await leaveRule(page, arrow);

        await page.keyboard.press(key);
        await page.keyboard.type('Q');

        await expect.poll(() => shapeOf(page)).toContain('Q');
        expect(await tablesAreSound(page)).toBe(true);
        await page.keyboard.press('ControlOrMeta+z');
        await page.keyboard.press('ControlOrMeta+z');
        await expect.poll(() => shapeOf(page)).toBe(loaded);
        expect(errors).toEqual([]);
      });
    }
  }
}

// A selection, which Lexical removes before it splits.
for (const select of ['Shift+ArrowUp', 'Shift+ArrowDown']) {
  test(`Enter works over a ${select} selection of rules in a cell`, async ({ page }) => {
    await load(page, row('<hr><hr>'));
    await page.locator(`${EDITOR} td p`).first().click();
    await expect.poll(() => caretNode(page)).toBe('paragraph');
    await page.keyboard.press(select);
    await expect
      .poll(() =>
        page
          .locator(EDITOR)
          .evaluate((root) => root.__lexicalEditor.getEditorState()._selection.isCollapsed()),
      )
      .toBe(false);

    await page.keyboard.press('Enter');
    await page.keyboard.type('Q');

    await expect.poll(() => shapeOf(page)).toContain('Q');
    await expect.poll(() => shapeOf(page)).toContain('tablecell[paragraph[abcd]]');
    expect(await tablesAreSound(page)).toBe(true);
  });
}

// ArrowLeft from the first rule puts the caret on the cell itself.
test('Enter works with the caret on a cell of rules', async ({ page }) => {
  await load(page, row('<hr><hr>'));
  await leaveRule(page, 'ArrowLeft');
  await expect.poll(() => caretNode(page)).toBe('tablecell');

  await page.keyboard.press('Enter');
  await page.keyboard.type('Q');

  await expect.poll(() => shapeOf(page)).toContain('Q');
  await expect.poll(() => shapeOf(page)).toContain('tablecell[paragraph[abcd]]');
});

const paste = (page, html, text = 'x') =>
  page.locator(EDITOR).evaluate(
    (editor, [data, plain]) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/html', data);
      if (plain !== null) clipboardData.setData('text/plain', plain);
      const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: clipboardData });
      editor.dispatchEvent(event);
    },
    [html, text],
  );

const isCollapsed = (page) =>
  page
    .locator(EDITOR)
    .evaluate((root) => root.__lexicalEditor.getEditorState()._selection.isCollapsed());

async function selectOverRule(page) {
  await load(page, '<p>abcd</p><hr><p>efgh</p>');
  const loaded = await shapeOf(page);
  await page.locator(`${EDITOR} p`).first().click();
  await page.keyboard.press('ControlOrMeta+a');
  await expect.poll(() => isCollapsed(page)).toBe(false);
  return loaded;
}

// A paste with nothing to insert must not remove what is selected. Plain text
// beside such HTML is something to insert (#393).
for (const html of ['<form><input value="v"></form>', '<script></script>']) {
  for (const [what, plain] of [
    ['no', null],
    ['an empty', ''],
  ]) {
    test(`pasting ${html} with ${what} plain text over a rule keeps the text`, async ({ page }) => {
      const loaded = await selectOverRule(page);

      await paste(page, html, plain);
      // What is typed next replaces the selection, so the paste has run by then.
      await expect.poll(() => shapeOf(page)).toBe(loaded);
      await page.keyboard.press('ArrowRight');
      await page.keyboard.type('Q');

      await expect.poll(() => shapeOf(page)).toBe('paragraph[abcd] rule paragraph[efghQ]');
    });
  }

  test(`pasting ${html} with plain text over a rule puts the text in`, async ({ page }) => {
    const loaded = await selectOverRule(page);

    await paste(page, html);
    await expect.poll(() => shapeOf(page)).toBe('paragraph[x]');
    await page.keyboard.press('ControlOrMeta+z');

    await expect.poll(() => shapeOf(page)).toBe(loaded);
  });
}

test('a paste over selected rules of a cell goes into the cell', async ({ page }) => {
  await load(page, row('<hr><hr>'));
  await page.locator(`${EDITOR} td p`).first().click();
  await expect.poll(() => caretNode(page)).toBe('paragraph');
  await page.keyboard.press('Shift+ArrowUp');
  await expect.poll(() => isCollapsed(page)).toBe(false);

  await paste(page, '<p>one</p>');

  await expect.poll(() => shapeOf(page)).toContain('one');
  await expect.poll(() => shapeOf(page)).toContain('tablecell[paragraph[abcd]]');
  expect(await tablesAreSound(page)).toBe(true);
});
