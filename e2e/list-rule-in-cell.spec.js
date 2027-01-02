// list-rule-in-cell.spec.js — the list buttons beside a horizontal rule that
// stands in a table cell: the cell stays a cell, and nothing is lost (#437).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';

const shapeOf = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const shape = (node) => {
      if (node.type === 'text') return node.text;
      if (node.type === 'horizontalrule') return 'hr';
      const names = { tablecell: 'td', tablerow: 'tr', paragraph: 'p', listitem: 'li' };
      return `${node.listType ?? names[node.type] ?? node.type}[${(node.children ?? []).map(shape).join('|')}]`;
    };
    return root.__lexicalEditor.getEditorState().toJSON().root.children.map(shape).join(' ');
  });

const settle = (page) =>
  page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );

const press = (page, name) => page.getByRole('button', { name, exact: true }).click();

async function load(page, content) {
  await page.goto(`/?seed=${encodeURIComponent(content)}`);
  await page.locator(EDITOR).getByText('aa', { exact: true }).click();
  return shapeOf(page);
}

async function selectAll(page) {
  await page.keyboard.press('ControlOrMeta+a');
  await settle(page);
}

const table = (first) =>
  `<p>aa</p><table><tbody><tr><td>${first}</td><td>t2</td></tr></tbody></table>`;

// What stands in the first cell, and what it holds with lists and without
for (const [what, content, listed, plain] of [
  ['a rule and a paragraph', '<hr><p>t1</p>', 'hr|number[li[t1]]', 'hr|p[t1]'],
  [
    'a paragraph, a rule and a paragraph',
    '<p>t1</p><hr><p>c1</p>',
    'number[li[t1]]|hr|number[li[c1]]',
    'p[t1]|hr|p[c1]',
  ],
  ['a quote that holds a rule', '<blockquote>t1<hr>c1</blockquote>', null, null],
  [
    'a table and a rule',
    '<table><tbody><tr><td>in</td></tr></tbody></table><hr>',
    'table[tr[td[number[li[in]]]]]|hr',
    'table[tr[td[p[in]]]]|hr',
  ],
  [
    'a table with a rule in its own cell',
    '<table><tbody><tr><td><p>in</p><hr></td></tr></tbody></table>',
    'table[tr[td[number[li[in]]|hr]]]',
    'table[tr[td[p[in]|hr]]]',
  ],
]) {
  test(`a list over a cell with ${what}, and no list again`, async ({ page }) => {
    const loaded = await load(page, table(content));
    await selectAll(page);
    const cells = (shape) => shape.match(/td\[/g).length;

    await press(page, 'Numbered List');
    await expect.poll(() => shapeOf(page)).toContain('li[t2]');
    const withLists = await shapeOf(page);
    expect(cells(withLists)).toBe(cells(loaded));
    expect(withLists).toContain('hr');
    if (listed) expect(withLists).toContain(`td[${listed}]`);

    await selectAll(page);
    await press(page, 'Numbered List');
    await expect.poll(() => shapeOf(page)).not.toContain('li[');
    const without = await shapeOf(page);
    expect(cells(without)).toBe(cells(loaded));
    expect(without).toContain('hr');
    for (const text of loaded.match(/[a-z]\d/g)) expect(without).toContain(text);
    if (plain) expect(without).toContain(`td[${plain}]`);

    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => shapeOf(page)).toBe(withLists);
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => shapeOf(page)).toBe(loaded);
  });
}

test('a list over two dragged cells with a rule answers and keeps both cells', async ({ page }) => {
  await load(page, table('<p>t1</p><hr><p>c1</p>'));
  const middle = async (text) => {
    const box = await page.locator(EDITOR).getByText(text, { exact: true }).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  await page.mouse.move(...(await middle('t1')));
  await page.mouse.down();
  await page.mouse.move(...(await middle('t2')), { steps: 5 });
  await page.mouse.up();
  await settle(page);

  await press(page, 'Bullet List');

  await expect
    .poll(() => shapeOf(page))
    .toContain('td[bullet[li[t1]]|hr|bullet[li[c1]]]|td[bullet[li[t2]]]');
});

test('a list item that holds a rule leaves the rule beside the paragraph', async ({ page }) => {
  await load(page, '<p>aa</p><ul><li>t1<hr>c1</li></ul>');
  await page.locator(EDITOR).getByText('t1', { exact: true }).click();

  await press(page, 'Bullet List');

  await expect.poll(() => shapeOf(page)).toBe('p[aa] p[t1] hr p[c1]');
});
