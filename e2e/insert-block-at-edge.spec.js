// insert-block-at-edge.spec.js — a rule or a table inserted at the start or the
// end of a block goes on that side of it and leaves no empty block, and a copied
// table takes no text of a list item into its cells (#385).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const ITEMS = '<ul><li>abcd</li><li>zz</li></ul>';

// The document's blocks, with each table as one word.
const shapeOf = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const shape = (node) => {
      if (node.type === 'text') return node.text;
      if (node.type === 'horizontalrule') return 'rule';
      if (node.type === 'table') return 'table';
      return `${node.tag ?? node.type}[${node.children.map(shape).join('|')}]`;
    };
    return root.__lexicalEditor.getEditorState().toJSON().root.children.map(shape).join(' ');
  });

// Lexical learns of a new caret a moment after the browser: wait until it has.
const caretKnownAt = (page, offset, word = 'abcd') =>
  expect
    .poll(() =>
      page.locator(EDITOR).evaluate((root) => {
        const editor = root.__lexicalEditor;
        const selection = editor.getEditorState()._selection;
        if (!selection?.isCollapsed?.()) return null;
        const { key, offset: at } = selection.anchor;
        return `${editor.getElementByKey(key)?.textContent} ${at}`;
      }),
    )
    .toBe(`${word} ${offset}`);

// Put the caret into a word, in the first element that matches.
async function caretIn(page, tag, offset, word = 'abcd') {
  await page.locator(`${EDITOR} ${tag}`, { hasText: word }).click();
  await page.keyboard.press(offset === word.length ? 'End' : 'Home');
  if (offset > 0 && offset < word.length) {
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
  }
  await caretKnownAt(page, offset, word);
}

const INSERT = {
  rule: (page) => page.getByRole('button', { name: 'Insert Horizontal Rule' }).click(),
  table: async (page) => {
    await page.getByRole('button', { name: 'Insert Table' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Insert', exact: true }).click();
  },
};

const LIST = 'ul[listitem[abcd]|listitem[zz]]';

for (const [name, html, tag, offset, what, shape] of [
  ['the end of an item', ITEMS, 'li', 4, 'rule', 'ul[listitem[abcd]] rule ul[listitem[zz]]'],
  ['the end of an item', ITEMS, 'li', 4, 'table', 'ul[listitem[abcd]] table ul[listitem[zz]]'],
  ['the start of an item', ITEMS, 'li', 0, 'rule', `rule ${LIST}`],
  ['the start of a heading', '<h2>abcd</h2>', 'h2', 0, 'rule', 'rule h2[abcd]'],
  ['the end of a heading', '<h2>abcd</h2>', 'h2', 4, 'table', 'h2[abcd] table paragraph[]'],
  [
    'the start of a quote',
    '<blockquote>abcd</blockquote>',
    'blockquote',
    0,
    'table',
    'table quote[abcd]',
  ],
  [
    'the end of a quote',
    '<blockquote>abcd</blockquote>',
    'blockquote',
    4,
    'rule',
    'quote[abcd] rule paragraph[]',
  ],
  // The last block gets a line behind it to type in.
  [
    'the end of the last item',
    '<ul><li>abcd</li></ul>',
    'li',
    4,
    'table',
    'ul[listitem[abcd]] table paragraph[]',
  ],
]) {
  test(`a ${what} inserted at ${name}, then Undo`, async ({ page }) => {
    await page.goto(`/?seed=${encodeURIComponent(html)}`);
    await caretIn(page, tag, offset);
    const before = await shapeOf(page);

    await INSERT[what](page);
    await expect.poll(() => shapeOf(page)).toBe(shape);

    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => shapeOf(page)).toBe(before);
  });
}

// What is typed next goes behind the new block, or stays in front of the text.
const NESTED = '<ul><li>abcd<ul><li>nnnn</li><li>mm</li></ul></li><li>zz</li></ul>';
for (const [name, html, tag, offset, what, shape] of [
  [
    'at the end of a quote that holds a paragraph',
    '<blockquote><p>abcd</p></blockquote>',
    'blockquote p',
    4,
    'rule',
    'quote[paragraph[abcd]] rule paragraph[Q]',
  ],
  [
    'at the start of a quote that holds a paragraph',
    '<blockquote><p>abcd</p></blockquote>',
    'blockquote p',
    0,
    'rule',
    'rule quote[paragraph[Qabcd]]',
  ],
  [
    'between two paragraphs of a quote',
    '<blockquote><p>abcd</p><p>efgh</p></blockquote>',
    'blockquote p',
    4,
    'rule',
    'quote[paragraph[abcd]] rule quote[paragraph[Qefgh]]',
  ],
  [
    'behind the only item',
    '<ul><li>abcd</li></ul>',
    'li',
    4,
    'rule',
    'ul[listitem[abcd]] rule paragraph[Q]',
  ],
  [
    'behind an item with a list under it',
    NESTED,
    'li',
    4,
    'rule',
    'ul[listitem[abcd]] rule ul[listitem[Qnnnn]|listitem[mm]|listitem[zz]]',
  ],
  ['in the middle of a heading', '<h2>abcd</h2>', 'h2', 2, 'rule', 'h2[ab] rule h2[Qcd]'],
  [
    'in the middle of an item',
    ITEMS,
    'li',
    2,
    'rule',
    'ul[listitem[ab]] rule ul[listitem[Qcd]|listitem[zz]]',
  ],
]) {
  test(`a ${what} ${name}`, async ({ page }) => {
    await page.goto(`/?seed=${encodeURIComponent(html)}`);
    await caretIn(page, tag, offset);

    await INSERT[what](page);
    await page.keyboard.type('Q');

    await expect.poll(() => shapeOf(page)).toBe(shape);
  });
}

// No item is lost in a list of three levels of mixed types.
const THREE = (a, b, c) =>
  `<${a}><li>aa<${b}><li>bb<${c}><li>cc</li><li>dd</li></${c}></li></${b}></li><li>ee</li></${a}>`;
const CUT_AT_BB = (a, b, c) =>
  `${a}[listitem[aa]|listitem[${b}[listitem[bb]]]] rule ${c}[listitem[Qcc]|listitem[dd]] ${a}[listitem[ee]]`;
const CUT_AT_CC = (a, b, c) =>
  `${a}[listitem[aa]|listitem[${b}[listitem[bb]|listitem[${c}[listitem[cc]]]]]] rule ${c}[listitem[Qdd]] ${a}[listitem[ee]]`;
for (const [a, b, c] of [
  ['ol', 'ul', 'ol'],
  ['ol', 'ol', 'ul'],
  ['ul', 'ol', 'ul'],
]) {
  for (const [place, word, offset, shape] of [
    ['at the end of bb', 'bb', 2, CUT_AT_BB],
    ['at the start of cc', 'cc', 0, null],
    ['at the end of cc', 'cc', 2, CUT_AT_CC],
    ['at the start of dd', 'dd', 0, CUT_AT_CC],
  ]) {
    test(`a rule ${place} in ${a} > ${b} > ${c} keeps every item`, async ({ page }) => {
      await page.goto(`/?seed=${encodeURIComponent(THREE(a, b, c))}`);
      await caretIn(page, 'span', offset, word);

      await INSERT.rule(page);
      await page.keyboard.type('Q');

      // The start of cc is the end of bb.
      const expected = (shape ?? CUT_AT_BB)(a, b, c);
      await expect.poll(() => shapeOf(page)).toBe(expected);
    });
  }
}

// The block goes to where the selection was made to, and the text stays.
for (const [direction, from, key, shape] of [
  ['forwards', 2, 'Shift+End', 'h2[abcd] rule paragraph[Q]'],
  ['backwards', 2, 'Shift+Home', 'rule h2[Qabcd]'],
]) {
  test(`a rule with a selection made ${direction} in a heading`, async ({ page }) => {
    await page.goto(`/?seed=${encodeURIComponent('<h2>abcd</h2>')}`);
    await caretIn(page, 'h2', from);
    await page.keyboard.press(key);
    await expect
      .poll(() =>
        page.locator(EDITOR).evaluate((root) => {
          const selection = root.__lexicalEditor.getEditorState()._selection;
          return Math.abs(selection.focus.offset - selection.anchor.offset);
        }),
      )
      .toBe(2);

    await INSERT.rule(page);
    await page.keyboard.type('Q');

    await expect.poll(() => shapeOf(page)).toBe(shape);
  });
}

for (const [name, offset, shape] of [
  ['in front of', 0, 'table ul[listitem[abcd]|listitem[zz]]'],
  ['in the middle of', 2, 'ul[listitem[ab]] table ul[listitem[cd]|listitem[zz]]'],
]) {
  test(`a copied table pasted ${name} an item's text takes none of it`, async ({ page }) => {
    const table = '<table><tbody><tr><td>1</td><td>2</td></tr></tbody></table>';
    await page.goto(`/?seed=${encodeURIComponent(`${table}<p>sep</p>${ITEMS}`)}`);
    const cells = page.locator(`${EDITOR} td`);
    const middle = async (index) => {
      const { x, y, width, height } = await cells.nth(index).boundingBox();
      return [x + width / 2, y + height / 2];
    };
    await page.mouse.move(...(await middle(0)));
    await page.mouse.down();
    await page.mouse.move(...(await middle(1)), { steps: 10 });
    await page.mouse.up();
    await expect
      .poll(() => cells.evaluateAll((all) => all.filter((c) => c.style.backgroundColor).length))
      .toBe(2);
    await page.keyboard.press('ControlOrMeta+c');
    await caretIn(page, 'li', offset);
    await page.keyboard.press('ControlOrMeta+v');

    await expect.poll(() => shapeOf(page)).toBe(`table paragraph[sep] ${shape}`);
    await expect(page.locator(`${EDITOR} table`).last().locator('td, th')).toHaveText(['1', '2']);
  });
}

// An empty line keeps Lexical's own way: typed text must not land in the cell
// itself, and a table on the last line has a line behind it.
test('a rule in an empty cell leaves a line to type in', async ({ page }) => {
  const table = '<table><tbody><tr><td><br></td><td>x</td></tr></tbody></table>';
  await page.goto(`/?seed=${encodeURIComponent(table)}`);
  await page.locator(`${EDITOR} td`).first().click();
  await expect
    .poll(() =>
      page
        .locator(EDITOR)
        .evaluate((root) => root.__lexicalEditor.getEditorState()._selection?.isCollapsed?.()),
    )
    .toBe(true);

  await INSERT.rule(page);
  await page.keyboard.type('Q');

  await expect(page.locator(`${EDITOR} td`).first().locator('p', { hasText: 'Q' })).toHaveCount(1);
});

test('a table on the empty last line leaves a line behind it', async ({ page }) => {
  await page.goto('/');
  const editor = page.locator(EDITOR);
  await editor.click();
  await page.keyboard.type('abcd');
  await page.keyboard.press('Enter');

  await INSERT.table(page);

  await expect.poll(() => shapeOf(page)).toMatch(/^paragraph\[abcd\] .*table paragraph\[\]$/);
});
