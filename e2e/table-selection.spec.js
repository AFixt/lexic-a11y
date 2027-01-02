// table-selection.spec.js — a caret is there after a cell selection, and a table
// keeps out what follows it (#250).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const TABLE =
  '<p>a</p><table><tbody><tr><td>h1</td><td>h2</td></tr>' +
  '<tr><td>c1</td><td>c2</td></tr></tbody></table><p>zz</p>';

// The editor learns of a new caret a moment after the browser moves it, and a
// test is quick enough to press the next key before that.
const press = async (page, key) => {
  await page.keyboard.press(key);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
};
const open = async (page, content = TABLE) => {
  await page.goto(`/?seed=${encodeURIComponent(content)}`);
  await expect(page.locator(`${EDITOR} td`)).toHaveCount(4);
  await page.locator(`${EDITOR} td`).first().click();
  await press(page, 'End');
};
const highlighted = (page) =>
  page
    .locator(`${EDITOR} td`)
    .evaluateAll((all) =>
      all.filter((cell) => cell.style.backgroundColor).map((cell) => cell.textContent),
    );
const cells = (page) => page.locator(`${EDITOR} td`);
const outside = (page) => page.locator(`${EDITOR} > p`);

for (const [name, select] of [
  ['Shift+Down', ['Shift+ArrowDown']],
  ['Shift+Right twice', ['Shift+ArrowRight', 'Shift+ArrowRight']],
]) {
  test(`${name}, Delete, then typing stays in the table`, async ({ page }) => {
    await open(page);
    for (const key of select) await press(page, key);
    await expect.poll(async () => (await highlighted(page)).length).toBeGreaterThan(0);
    await page.keyboard.press('Delete');
    await page.keyboard.type('X');
    await expect(cells(page).filter({ hasText: 'X' })).toHaveCount(1);
    await expect(outside(page)).toHaveText(['a', 'zz']);
    await expect(cells(page).first()).toHaveText('X');
  });

  test(`${name}, then typing stays in the table and keeps the text`, async ({ page }) => {
    await open(page);
    for (const key of select) await press(page, key);
    await expect.poll(async () => (await highlighted(page)).length).toBeGreaterThan(0);
    await page.keyboard.type('XY');
    await expect(cells(page).filter({ hasText: 'XY' })).toHaveCount(1);
    await expect(outside(page)).toHaveText(['a', 'zz']);
    await expect(page.locator(`${EDITOR} table`)).toContainText('h1');
  });
}

// One Shift+Down selects the caret's own cell, and shows just that one.
test('Delete empties the cells that are shown as selected', async ({ page }) => {
  await open(page);
  await press(page, 'Shift+ArrowDown');
  await expect.poll(() => highlighted(page)).toEqual(['h1']);
  await press(page, 'Shift+ArrowDown');
  await expect.poll(() => highlighted(page)).toEqual(['h1', 'c1']);
  await page.keyboard.press('Delete');
  await expect(cells(page)).toHaveText(['', 'h2', '', 'c2']);
});

for (const [name, block] of [
  ['paragraph', '<p>zz</p>'],
  ['heading', '<h2>zz</h2>'],
]) {
  for (const key of ['Backspace', 'Control+Backspace']) {
    test(`${key} at the start of a ${name} after a table stays outside it`, async ({ page }) => {
      await open(page, TABLE.replace('<p>zz</p>', block));
      await page.locator(`${EDITOR} > :last-child`).click();
      await press(page, 'Home');
      await press(page, key);
      await page.keyboard.type('X');
      await expect(cells(page)).toHaveText(['h1', 'h2', 'c1', 'c2']);
      await expect(page.locator(`${EDITOR} > :last-child`)).toHaveText('Xzz');
    });
  }
}

// Backspace at the start of what follows a table takes nothing away (#399).
const DOT = '<img src="https://example.com/dot.png" alt="dot">';
for (const [name, block, text] of [
  ['a paragraph that starts with a space', '<p>&nbsp;<b>words</b></p>', '\u00a0words'],
  ['a list item that starts with a space', '<ul><li>&nbsp;<b>words</b></li></ul>', '\u00a0words'],
  [
    'a quote that starts with a space',
    '<blockquote>&nbsp;<b>words</b></blockquote>',
    '\u00a0words',
  ],
  ['an image alone', `<p>${DOT}</p>`, ''],
  ['an image in a list item', `<ul><li>${DOT}</li></ul>`, ''],
]) {
  for (const key of ['Backspace', 'Control+Backspace']) {
    test(`${key} keeps ${name} that follows a table`, async ({ page }) => {
      await open(page, TABLE.replace('<p>zz</p>', block));
      const last = page.locator(`${EDITOR} > :last-child`);
      await last.click({ position: { x: 2, y: 2 } });
      await press(page, 'Home');
      await press(page, key);

      await expect(cells(page)).toHaveText(['h1', 'h2', 'c1', 'c2']);
      await expect(page.locator(`${EDITOR} table + *`)).toHaveText(text);
      await expect(page.locator(`${EDITOR} img`)).toHaveCount(block.includes('<img') ? 1 : 0);
      await expect(page.locator(`${EDITOR} table img`)).toHaveCount(0);
    });
  }
}

test('typing after the help closes stays in the selected cells', async ({ page }) => {
  await open(page);
  await press(page, 'Shift+ArrowDown');
  await expect.poll(() => highlighted(page)).toEqual(['h1']);
  await press(page, 'Shift+ArrowDown');
  await expect.poll(() => highlighted(page)).toEqual(['h1', 'c1']);
  await press(page, 'Control+d');
  await expect(page.getByRole('button', { name: 'Close documentation' })).toBeFocused();
  await press(page, 'Escape');
  await page.keyboard.type('X');
  await expect(outside(page)).toHaveText(['a', 'zz']);
  await expect(cells(page).filter({ hasText: 'X' })).toHaveCount(1);
});

test('Control+Delete in front of a table keeps its cells', async ({ page }) => {
  await open(page);
  await outside(page).first().click();
  await press(page, 'End');
  await press(page, 'Control+Delete');
  await page.keyboard.type('X');
  await expect(cells(page)).toHaveText(['h1', 'h2', 'c1', 'c2']);
  await expect(outside(page)).toHaveText(['aX', 'zz']);
});

test('Control+Backspace on an empty line after a table keeps the last cell', async ({ page }) => {
  await open(page);
  await outside(page).last().click();
  await press(page, 'End');
  await press(page, 'Control+Backspace');
  await expect(outside(page).last()).toHaveText('');
  await press(page, 'Control+Backspace');
  await expect(cells(page)).toHaveText(['h1', 'h2', 'c1', 'c2']);
});

test('Delete at the end of a list in front of a table keeps its cells', async ({ page }) => {
  await open(page, TABLE.replace('<p>a</p>', '<ul><li>one</li><li>two</li></ul>'));
  await page.locator('.editor-input li').last().click();
  await press(page, 'End');
  await press(page, 'Delete');
  await page.keyboard.type('X');
  await expect(cells(page)).toHaveText(['h1', 'h2', 'c1', 'c2']);
  await expect(page.locator('.editor-input li')).toHaveText(['one', 'twoX']);
});

test('Control+Delete with only spaces left before a table keeps its cells', async ({ page }) => {
  await open(page);
  await outside(page).first().click();
  await press(page, 'End');
  await page.keyboard.type('  ');
  await press(page, 'ArrowLeft');
  await press(page, 'ArrowLeft');
  await press(page, 'Control+Delete');
  await page.keyboard.type('X');
  await expect(cells(page)).toHaveText(['h1', 'h2', 'c1', 'c2']);
  await expect(outside(page)).toHaveText(['aX', 'zz']);
});

// A table too wide for the editor scrolls in the editing area (#342).
for (const [width, columns] of [
  [1280, 14],
  [320, 3],
]) {
  test(`${columns} columns at ${width}px do not scroll the page sideways`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const row = Array.from({ length: columns }, (_, i) => `<td>column${i}</td>`).join('');
    await page.goto(
      `/?seed=${encodeURIComponent(`<table><tbody><tr>${row}</tr></tbody></table>`)}`,
    );
    const last = page.locator(`${EDITOR} td`).last();
    await expect(page.locator(`${EDITOR} td`)).toHaveCount(columns);
    // The demo page's output box shows the HTML as one long line.
    await page.addStyleTag({ content: 'body > * pre { display: none }' });

    // Typing in the last cell brings it into the editing area.
    await last.click();
    await page.keyboard.type('Z');
    await expect(last).toContainText('Z');
    await expect(last).toBeInViewport();
    const area = await page.locator(EDITOR).boundingBox();
    const cell = await last.boundingBox();
    expect(cell.x + cell.width).toBeLessThanOrEqual(area.x + area.width + 1);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('Tab and Shift+Tab bring the cell into view', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const row = Array.from({ length: 6 }, (_, i) => `<td>column${i}</td>`).join('');
  const table = `<table><tbody><tr>${row}</tr><tr>${row}</tr></tbody></table>`;
  await page.goto(`/?seed=${encodeURIComponent(table)}`);
  // A very short click can leave a cell selection behind (#346).
  await page.locator(`${EDITOR} td`).first().click({ delay: 80 });
  await press(page, 'End');

  // How far the cell with the caret sticks out of the editing area, at most.
  const outOfView = () =>
    page.evaluate((selector) => {
      const node = window.getSelection().anchorNode;
      const cell = (node instanceof Element ? node : node.parentElement).closest('td, th');
      const area = document.querySelector(selector).getBoundingClientRect();
      const box = cell.getBoundingClientRect();
      return Math.max(area.left - box.left, box.right - area.right);
    }, EDITOR);

  for (const key of [...Array(11).fill('Tab'), ...Array(11).fill('Shift+Tab')]) {
    await press(page, key);
    await expect.poll(outOfView).toBeLessThanOrEqual(1);
  }
});

// Select cells as a drag with the mouse does.
async function drag(page, from, to) {
  const middle = async (index) => {
    const box = await cells(page).nth(index).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  await page.mouse.move(...(await middle(from)));
  await page.mouse.down();
  await page.mouse.move(...(await middle(to)), { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await highlighted(page)).length).toBe(to - from + 1);
}

// Deleting every cell takes the table, and the caret stays where it stood (#400).
const ONLY_TABLE = TABLE.replace('<p>a</p>', '').replace('<p>zz</p>', '');
for (const [place, content, lines] of [
  ['between two lines', TABLE, ['a', 'Xzz']],
  ['after a line', TABLE.replace('<p>zz</p>', ''), ['a', 'X']],
  ['before a line', TABLE.replace('<p>a</p>', ''), ['Xzz']],
  ['alone', ONLY_TABLE, ['X']],
]) {
  for (const key of ['Delete', 'Backspace', 'Control+Backspace', 'Control+Delete', 'cut']) {
    test(`typing after ${key} of all cells of a table ${place} goes there`, async ({ page }) => {
      await open(page, content);
      await drag(page, 0, 3);

      await press(page, key === 'cut' ? 'ControlOrMeta+x' : key);
      await expect(cells(page)).toHaveCount(0);
      await page.keyboard.type('X');

      await expect(outside(page)).toHaveText(lines);
      // One step for the typed letter, and one for the table.
      await press(page, 'ControlOrMeta+z');
      await press(page, 'ControlOrMeta+z');
      await expect(cells(page)).toHaveText(['h1', 'h2', 'c1', 'c2']);
    });
  }
}

for (const key of ['Control+Backspace', 'Control+Delete']) {
  test(`typing after ${key} on some cells goes into the first of them`, async ({ page }) => {
    await open(page);
    await drag(page, 0, 1);

    await press(page, key);
    await page.keyboard.type('X');

    await expect(cells(page)).toHaveText(['X', '', 'c1', 'c2']);
    await expect(outside(page)).toHaveText(['a', 'zz']);
  });
}
