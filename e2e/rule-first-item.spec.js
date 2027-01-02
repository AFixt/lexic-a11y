// rule-first-item.spec.js — a list item or quote that starts with a rule or a
// table takes Enter, paste and the block buttons as any other does (#419).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';

const shapeOf = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const shape = (node) => {
      if (node.type === 'text') return node.text;
      if (node.type === 'horizontalrule') return 'hr';
      if (node.type === 'linebreak') return 'br';
      const names = { tablecell: 'td', tablerow: 'tr', paragraph: 'p', listitem: 'li' };
      const type = node.type === 'heading' ? node.tag : (node.listType ?? node.type);
      return `${names[type] ?? type}[${(node.children ?? []).map(shape).join('|')}]`;
    };
    return root.__lexicalEditor.getEditorState().toJSON().root.children.map(shape).join(' ');
  });

const settle = (page) =>
  page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );

const button = (page, name) => page.getByRole('button', { name, exact: true });

const list = (...items) => `<ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;
const TABLE = '<table><tbody><tr><td>t</td></tr></tbody></table>';
const T = 'table[tr[td[p[t]]]]';

const ITEM = list('aa', '<hr>bbbb', 'cc');
const FIRST = list('<hr>bbbb', 'cc');
const NESTED = list(`aa${list('<hr>bbbb')}`, 'cc');
const CELL = `<table><tbody><tr><td>${FIRST}</td></tr></tbody></table>`;
const TABLE_ITEM = list(`${TABLE}bbbb`, 'cc');
const QUOTE = '<blockquote><hr>bbbb</blockquote><p>z</p>';

// Load, and put the caret into `bbbb`: in the middle unless `moves` says else.
async function caretIn(page, content, moves = ['End', 'ArrowLeft', 'ArrowLeft']) {
  await page.goto(`/?seed=${encodeURIComponent(content)}`);
  await expect(page.locator(EDITOR)).toContainText('bbbb');
  const loaded = await shapeOf(page);
  await page.locator(EDITOR).getByText('bbbb').click();
  for (const move of moves) await page.keyboard.press(move);
  await settle(page);
  return loaded;
}

const ENTER = [
  ['a later item', ITEM, 'bullet[li[aa]|li[hr|bb]|li[Qbb]|li[cc]]'],
  ['the first item', FIRST, 'bullet[li[hr|bb]|li[Qbb]|li[cc]]'],
  ['a nested item', NESTED, 'bullet[li[aa]|li[bullet[li[hr|bb]|li[Qbb]]]|li[cc]]'],
  ['an item in a cell', CELL, 'table[tr[td[bullet[li[hr|bb]|li[Qbb]|li[cc]]]]]'],
  ['an item with a table first', TABLE_ITEM, `bullet[li[${T}|bb]|li[Qbb]|li[cc]]`],
  ['a quote', QUOTE, 'quote[hr|bb] p[Qbb] p[z]'],
];

for (const [what, content, wanted] of ENTER) {
  test(`Enter in the text of ${what} splits it`, async ({ page }) => {
    await caretIn(page, content);

    await page.keyboard.press('Enter');
    await page.keyboard.type('Q');

    await expect.poll(() => shapeOf(page)).toBe(wanted);
  });
}

test('Enter at the end of an item adds an item behind it', async ({ page }) => {
  await caretIn(page, ITEM, ['End']);

  await page.keyboard.press('Enter');
  await page.keyboard.type('Q');

  await expect.poll(() => shapeOf(page)).toBe('bullet[li[aa]|li[hr|bbbb]|li[Q]|li[cc]]');
});

test('Shift+Enter breaks the line inside the item', async ({ page }) => {
  await caretIn(page, ITEM);

  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('Q');

  await expect.poll(() => shapeOf(page)).toBe('bullet[li[aa]|li[hr|bb|br|Qbb]|li[cc]]');
});

test('Enter in front of the rule adds an item in front, in the list', async ({ page }) => {
  await page.goto(`/?seed=${encodeURIComponent(ITEM)}`);
  await page.locator(`${EDITOR} hr`).click();
  await settle(page);
  await page.keyboard.press('ArrowLeft');
  await settle(page);

  await page.keyboard.press('Enter');
  await page.keyboard.type('Q');

  await expect.poll(() => shapeOf(page)).toBe('bullet[li[aa]|li[Q]|li[hr|bbbb]|li[cc]]');
});

const IN_FRONT = [
  ['H1', list('<hr>'), 'p[aa] h1[Q] bullet[li[hr]] p[cc]'],
  ['H1', list('<hr>bb'), 'p[aa] h1[Q] bullet[li[hr|bb]] p[cc]'],
  ['Code Block', list('<hr>bb'), 'p[aa] code[Q] bullet[li[hr|bb]] p[cc]'],
  ['H1', '<h2><hr></h2>', 'p[aa] h1[Q] h2[hr] p[cc]'],
];

for (const [name, block, wanted] of IN_FRONT) {
  test(`${name} in front of the rule of ${block} makes a block in front`, async ({ page }) => {
    await page.goto(`/?seed=${encodeURIComponent(`<p>aa</p>${block}<p>cc</p>`)}`);
    await page.locator(`${EDITOR} hr`).click();
    await settle(page);
    await page.keyboard.press('ArrowLeft');
    await settle(page);

    await button(page, name).click();
    await page.keyboard.type('Q');

    await expect.poll(() => shapeOf(page)).toBe(wanted);
  });
}

const BUTTONS = [
  ['H2', ITEM, 'bullet[li[aa]] hr h2[bbbb] bullet[li[cc]]'],
  ['H2', TABLE_ITEM, `${T} h2[bbbb] bullet[li[cc]]`],
  ['H2', QUOTE, 'hr h2[bbbb] p[z]'],
  ['Blockquote', ITEM, 'bullet[li[aa]] quote[hr|bbbb] bullet[li[cc]]'],
  ['Blockquote', QUOTE, 'hr p[bbbb] p[z]'],
  ['Code Block', ITEM, 'bullet[li[aa]] hr code[bbbb] bullet[li[cc]]'],
  ['Numbered List', ITEM, 'number[li[aa]|li[hr|bbbb]|li[cc]]'],
  ['Bullet List', ITEM, 'p[aa] hr p[bbbb] p[cc]'],
  ['Bullet List', TABLE_ITEM, `${T} p[bbbb] p[cc]`],
  ['Clear Formatting', TABLE_ITEM, `${T} p[bbbb] p[cc]`],
];

for (const [name, content, wanted] of BUTTONS) {
  for (const [where, moves] of [
    ['with the caret', undefined],
    ['with a word selected', ['End', 'Shift+ArrowLeft', 'Shift+ArrowLeft']],
  ]) {
    test(`${name} ${where} changes ${content.replace(/<\/?t.*t>/, '<table>')}`, async ({
      page,
    }) => {
      const loaded = await caretIn(page, content, moves);

      await button(page, name).click();

      await expect.poll(() => shapeOf(page)).toBe(wanted);
      await button(page, 'Undo').click();
      await expect.poll(() => shapeOf(page)).toBe(loaded);
    });
  }
}

const paste = (page, type, value) =>
  page.locator(EDITOR).evaluate(
    (root, [kind, data]) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData(kind, data);
      const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
      // Firefox does not take the data from the constructor.
      Object.defineProperty(event, 'clipboardData', { value: clipboardData });
      root.dispatchEvent(event);
    },
    [type, value],
  );

const PASTED = [
  ['text', 'text/plain', 'X', 'bullet[li[aa]|li[hr|bbXbb]|li[cc]]'],
  ['a list', 'text/html', list('X', 'Y'), 'bullet[li[aa]|li[hr|bb]|li[X]|li[Ybb]|li[cc]]'],
];

for (const [what, type, value, wanted] of PASTED) {
  test(`pasted ${what} goes into the item`, async ({ page }) => {
    await caretIn(page, ITEM);

    await paste(page, type, value);

    await expect.poll(() => shapeOf(page)).toBe(wanted);
  });
}

// Load a cell with `content` and a cell with `zz`, and select both by dragging.
async function dragCells(page, content) {
  const seed = `<table><tbody><tr><td>${content}</td><td>zz</td></tr></tbody></table>`;
  await page.goto(`/?seed=${encodeURIComponent(seed)}`);
  const middle = async (text) => {
    const box = await page.locator(EDITOR).getByText(text, { exact: true }).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  await page.mouse.move(...(await middle('bbbb')));
  const loaded = await shapeOf(page);
  await page.mouse.down();
  await page.mouse.move(...(await middle('zz')), { steps: 5 });
  await page.mouse.up();
  await settle(page);
  return loaded;
}

const IN_CELLS = [
  ['an item with a rule first', list('<hr>bbbb', 'c1'), ['hr']],
  ['an item with a table first', list(`${TABLE}bbbb`, 'c1'), [T]],
  ['a later item', list('c0', '<hr>bbbb', 'c1'), ['hr']],
  ['a nested item', list(`c0${list(`${TABLE}bbbb`)}`, 'c1'), [T]],
  ['a quote with a rule first', '<blockquote><hr>bbbb</blockquote>', ['hr']],
];

for (const [what, content, kept] of IN_CELLS) {
  for (const [name, type] of [
    ['H2', 'h2'],
    ['Code Block', 'code'],
    ['Blockquote', 'quote'],
  ]) {
    test(`${name} changes ${what} in selected cells, and a second press back`, async ({ page }) => {
      const loaded = await dragCells(page, content);

      await button(page, name).click();
      // A quote keeps a table in it, a heading and code do not.
      await expect
        .poll(async () =>
          (await shapeOf(page)).replace(/\[(hr|table\[tr\[td\[\w+\[t\]\]\]\])\|/, '['),
        )
        .toContain(`${type}[bbbb]`);
      expect(await shapeOf(page)).toContain(`${type}[zz]`);
      await expect(button(page, name)).toHaveAttribute('aria-pressed', 'true');

      await button(page, name).click();
      await expect.poll(() => shapeOf(page)).toMatch(/p\[(hr\|)?bbbb\]/);
      const back = await shapeOf(page);
      expect(back).toContain('p[zz]');
      expect(back).not.toContain(`${type}[`);
      for (const node of kept) expect(back).toContain(node);
      await expect(button(page, name)).toHaveAttribute('aria-pressed', 'false');

      await button(page, 'Undo').click();
      await button(page, 'Undo').click();
      await expect.poll(() => shapeOf(page)).toBe(loaded);
    });
  }
}
