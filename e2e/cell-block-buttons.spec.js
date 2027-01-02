// cell-block-buttons.spec.js — the heading, quote and code buttons change the
// blocks of selected table cells, as they do a text selection (#441).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';

const shapeOf = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const shape = (node) => {
      if (node.type === 'text') return node.text;
      if (node.type === 'horizontalrule') return 'hr';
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

const table = (...rows) =>
  `<p>out</p><table><tbody>${rows.map((cells) => `<tr>${cells}</tr>`).join('')}</tbody></table>`;
const td = (content) => `<td>${content}</td>`;
const IMAGE =
  '<img alt="dot" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7">';

// Load, and select the cells from `aa` to `bb` by dragging.
async function dragCells(page, content) {
  await page.goto(`/?seed=${encodeURIComponent(content)}`);
  const middle = async (text) => {
    const box = await page.locator(EDITOR).getByText(text, { exact: true }).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  await page.mouse.move(...(await middle('aa')));
  const loaded = await shapeOf(page);
  await page.mouse.down();
  await page.mouse.move(...(await middle('bb')), { steps: 5 });
  await page.mouse.up();
  await settle(page);
  return loaded;
}

const COMMANDS = [
  ['H2', (page) => button(page, 'H2').click(), 'H2', 'h2'],
  ['the heading shortcut', (page) => page.keyboard.press('ControlOrMeta+Alt+2'), 'H2', 'h2'],
  ['Blockquote', (page) => button(page, 'Blockquote').click(), 'Blockquote', 'quote'],
  ['Code Block', (page) => button(page, 'Code Block').click(), 'Code Block', 'code'],
];

const CELLS = [
  ['two cells', table(td('aa') + td('bb') + td('cc'))],
  ['cells with a rule', table(td('<p>aa</p><hr><p>cc</p>') + td('bb'))],
  ['a merged cell', table('<td colspan="2">aa</td>', td('bb') + td('cc'))],
  ['a list in a cell', table(td('<ul><li>aa</li></ul>') + td('bb'))],
  ['a cell with only an image', table(td('aa') + td(IMAGE) + td('bb'))],
];

for (const [command, run, name, type] of COMMANDS) {
  for (const [what, content] of CELLS) {
    test(`${command} changes ${what}, and a second press changes them back`, async ({ page }) => {
      const loaded = await dragCells(page, content);

      await run(page);
      await expect.poll(() => shapeOf(page)).toContain(`${type}[aa]`);
      const changed = await shapeOf(page);
      expect(changed).toContain(`${type}[bb]`);
      expect(changed).toMatch(/^p\[out\] table\[/);
      if (content.includes('<hr>')) expect(changed).toContain(`${type}[aa]|hr|${type}[cc]`);
      if (content.includes('<img')) expect(changed).toContain(`td[${type}[image[]]]`);
      await expect(button(page, name)).toHaveAttribute('aria-pressed', 'true');

      await run(page);
      await expect.poll(() => shapeOf(page)).toContain('p[aa]');
      expect(await shapeOf(page)).toContain('p[bb]');
      expect(await shapeOf(page)).not.toContain(`${type}[`);
      await expect(button(page, name)).toHaveAttribute('aria-pressed', 'false');

      await button(page, 'Undo').click();
      await expect.poll(() => shapeOf(page)).toBe(changed);
      await button(page, 'Undo').click();
      await expect.poll(() => shapeOf(page)).toBe(loaded);
    });
  }
}

test('a heading over cells of a table in a list item leaves the item', async ({ page }) => {
  const inner = '<table><tbody><tr><td>aa</td><td>bb</td></tr></tbody></table>';
  await dragCells(page, `<ul><li>out${inner}</li></ul>`);

  await button(page, 'H2').click();

  await expect.poll(() => shapeOf(page)).toContain('td[h2[aa]]|td[h2[bb]]');
  expect(await shapeOf(page)).toContain('li[out|table[');
});
