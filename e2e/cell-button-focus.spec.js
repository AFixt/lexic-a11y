// cell-button-focus.spec.js — after a toolbar button on selected table cells the
// focus is in the text area again, as with selected text (#443).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';

const shapeOf = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const shape = (node) => {
      if (node.type === 'text') return node.format ? `${node.text}:${node.format}` : node.text;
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

// Load a table, and select the cells from `aa` to `bb` by dragging.
async function dragCells(page) {
  const content = '<table><tbody><tr><td>aa</td><td>bb</td><td>cc</td></tr></tbody></table>';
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

const BUTTONS = [
  ['Bold', 'td[p[aa:1]]|td[p[bb:1]]'],
  ['Bullet List', 'td[bullet[li[aa]]]|td[bullet[li[bb]]]'],
  ['H2', 'td[h2[aa]]|td[h2[bb]]'],
  ['Blockquote', 'td[quote[aa]]|td[quote[bb]]'],
  ['Code Block', 'td[code[aa]]|td[code[bb]]'],
];

const PRESS = {
  'a click': (page, name) => button(page, name).click(),
  'Enter': async (page, name) => {
    await button(page, name).focus();
    await page.keyboard.press('Enter');
  },
};

for (const [name, wanted] of BUTTONS) {
  for (const [how, press] of Object.entries(PRESS)) {
    test(`${name} by ${how} gives the focus back, and Ctrl+Z takes it back`, async ({ page }) => {
      const loaded = await dragCells(page);

      await press(page, name);

      await expect(page.locator(EDITOR)).toBeFocused();
      await expect.poll(() => shapeOf(page)).toContain(wanted);

      await page.keyboard.press('ControlOrMeta+z');
      await expect.poll(() => shapeOf(page)).toBe(loaded);
    });
  }
}

test('the cells stay selected for a second button', async ({ page }) => {
  // Bold and italic together have the format 3.
  await dragCells(page);

  await button(page, 'Bold').click();
  await expect(page.locator(EDITOR)).toBeFocused();
  await button(page, 'Italic').click();

  await expect.poll(() => shapeOf(page)).toContain('td[p[aa:3]]|td[p[bb:3]]|td[p[cc]]');
  await expect(button(page, 'Bold')).toHaveAttribute('aria-pressed', 'true');
});

// The press that takes the last step back or forward disables its own button.
test('the last Undo and Redo give the focus back', async ({ page }) => {
  const loaded = await dragCells(page);
  await button(page, 'Bold').click();
  await expect(page.locator(EDITOR)).toBeFocused();

  await button(page, 'Undo').click();
  await expect(button(page, 'Undo')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator(EDITOR)).toBeFocused();
  await expect.poll(() => shapeOf(page)).toBe(loaded);

  await button(page, 'Redo').click();
  await expect(button(page, 'Redo')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator(EDITOR)).toBeFocused();
});

test('a button with nothing to do keeps the focus', async ({ page }) => {
  await dragCells(page);

  await expect(button(page, 'Redo')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Redo').focus();
  await page.keyboard.press('Enter');
  await settle(page);

  await expect(button(page, 'Redo')).toBeFocused();
});

for (const name of ['Insert Image', 'Insert Table', 'Show Help']) {
  test(`the ${name} dialog still gives the focus back to its button`, async ({ page }) => {
    await dragCells(page);

    await button(page, name).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.locator('[role="dialog"] :focus')).toHaveCount(1);
    await page.keyboard.press('Escape');

    await expect(button(page, name)).toBeFocused();
  });
}
