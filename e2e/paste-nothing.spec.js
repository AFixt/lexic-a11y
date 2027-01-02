// paste-nothing.spec.js — a paste puts in what the clipboard holds: over selected
// table cells, and when nothing is left of its HTML (#393).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const TABLE =
  '<p>top</p><table><tbody><tr><td>c1</td><td>c2</td></tr><tr><td>c3</td><td>c4</td></tr></tbody></table>';

const cells = (page) => page.locator(`${EDITOR} table td, ${EDITOR} table th`);

async function open(page, content = TABLE) {
  await page.goto(`/?seed=${encodeURIComponent(content)}`);
  await expect(page.locator(EDITOR)).toContainText('top');
}

// Copy from the page around the editor, as from another document.
async function copyFromPage(page, html) {
  await page.evaluate((markup) => {
    const source = document.createElement('div');
    source.innerHTML = markup;
    document.body.prepend(source);
    const range = document.createRange();
    range.selectNodeContents(source);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    document.addEventListener('copy', () => setTimeout(() => source.remove()), { once: true });
  }, html);
  await page.keyboard.press('ControlOrMeta+c');
}

// Select the first two cells as a drag with the mouse does.
async function selectTwoCells(page) {
  const middle = async (index) => {
    const box = await cells(page).nth(index).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  await page.mouse.move(...(await middle(0)));
  await page.mouse.down();
  await page.mouse.move(...(await middle(1)), { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(() =>
      page
        .locator(EDITOR)
        .evaluate((root) => 'gridKey' in (root.__lexicalEditor.getEditorState()._selection ?? {})),
    )
    .toBe(true);
}

for (const [what, html, second] of [
  ['a word', '<b>new</b>', 'c2new'],
  ['two paragraphs', '<p>one</p><p>two</p>', /c2.*one.*two/],
]) {
  test(`${what} from outside, pasted over selected cells, goes into the last one`, async ({
    page,
  }) => {
    await open(page);
    await copyFromPage(page, html);
    await selectTwoCells(page);

    await page.keyboard.press('ControlOrMeta+v');

    await expect(cells(page).nth(1)).toHaveText(second);
    await expect(cells(page).nth(0)).toHaveText('c1');
    await expect(cells(page)).toHaveCount(4);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(cells(page)).toHaveText(['c1', 'c2', 'c3', 'c4']);
  });
}

test('cells copied in the editor replace the selected cells', async ({ page }) => {
  await open(page, TABLE.replace('c1', 'a1').replace('c2', 'a2'));
  await selectTwoCells(page);
  await page.keyboard.press('ControlOrMeta+c');
  // The second row
  const from = await cells(page).nth(2).boundingBox();
  const to = await cells(page).nth(3).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 5 });
  await page.mouse.up();

  await page.keyboard.press('ControlOrMeta+v');

  await expect(cells(page)).toHaveText(['a1', 'a2', 'a1', 'a2']);
});

for (const [what, html] of [
  ['a whole form', '<form><p>page text</p></form>'],
  ['a whole button', '<button>page text</button>'],
]) {
  test(`the text of ${what} arrives`, async ({ page }) => {
    await open(page, '<p>top</p>');
    await copyFromPage(page, html);
    await page.locator(`${EDITOR} p`).click();
    await page.keyboard.press('End');

    await page.keyboard.press('ControlOrMeta+v');

    await expect(page.locator(EDITOR)).toContainText('page text');
    await expect(page.locator(EDITOR)).toContainText('top');
  });
}

// Firefox sends this paste to the body: there is no browser selection over cells.
async function selectTwoCellsByKeys(page) {
  await cells(page).nth(2).click();
  for (const key of ['End', 'Shift+ArrowRight', 'Shift+ArrowRight']) {
    await page.keyboard.press(key);
    // The editor learns of a new selection a moment after the browser.
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
  }
  await expect
    .poll(() =>
      page
        .locator(EDITOR)
        .evaluate((root) => 'gridKey' in (root.__lexicalEditor.getEditorState()._selection ?? {})),
    )
    .toBe(true);
}

test('cells copied in the editor replace cells selected with Shift+Right', async ({ page }) => {
  await open(page, TABLE.replace('c1', 'a1').replace('c2', 'a2'));
  await selectTwoCells(page);
  await page.keyboard.press('ControlOrMeta+c');
  await selectTwoCellsByKeys(page);

  await page.keyboard.press('ControlOrMeta+v');

  await expect(cells(page)).toHaveText(['a1', 'a2', 'a1', 'a2']);
});

test('a word from outside goes into cells selected with Shift+Right', async ({ page }) => {
  await open(page);
  await copyFromPage(page, 'new');
  await selectTwoCellsByKeys(page);

  await page.keyboard.press('ControlOrMeta+v');

  await expect(cells(page)).toHaveText(['c1', 'c2', 'c3', 'c4new']);
});
