// inline-image-keys.spec.js — Enter, Backspace and Delete on an inline image
// selected as a node (#193). Lexical's NodeSelection ignores these keys, so
// the browser applied them at whatever stale DOM caret it had.
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const CHIP = `${EDITOR} img[alt="Paragraph break"]`;
const SEED =
  '<ul><li>first</li><li>several<img src="afixt-adf-media:%7B%7D" alt="Paragraph break">paragraphs</li></ul>';
const CHIP_STYLE = `${CHIP} { display: inline-block; padding: 2px 8px; border: 1px dashed currentcolor; }`;

// Each list item's text, with the image shown where it sits.
async function items(page) {
  return page.locator(`${EDITOR} li`).evaluateAll((lis) =>
    lis.map((li) => {
      const copy = li.cloneNode(true);
      copy.querySelectorAll('img').forEach((img) => img.replaceWith('[img]'));
      return copy.textContent;
    }),
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto(`/?seed=${encodeURIComponent(SEED)}`);
  await page.addStyleTag({ content: CHIP_STYLE });
  await expect(page.locator(CHIP)).toBeVisible();
});

// Select the image as a node: click beside it (the click handler places the
// caret at once), then arrow across it. 'ArrowLeft' starts from its right side
// and 'ArrowRight' from its left.
async function selectImage(page, arrow) {
  const box = await page.locator(CHIP).boundingBox();
  const x = arrow === 'ArrowLeft' ? box.width - 3 : 3;
  await page.locator(CHIP).click({ position: { x, y: box.height / 2 } });
  await page.keyboard.press(arrow);
  // A range selection has no _nodes; a NodeSelection holds the image's key.
  await expect
    .poll(() =>
      page
        .locator(EDITOR)
        .evaluate((root) => root.__lexicalEditor.getEditorState()._selection?._nodes?.size),
    )
    .toBe(1);
}

for (const [arrow, expected] of [
  ['ArrowLeft', ['first', 'several', 'E[img]paragraphs']],
  ['ArrowRight', ['first', 'several[img]', 'Eparagraphs']],
]) {
  test(`Enter splits beside an image selected with ${arrow}`, async ({ page }) => {
    await selectImage(page, arrow);
    await page.keyboard.press('Enter');
    await page.keyboard.type('E');

    await expect.poll(() => items(page)).toEqual(expected);
  });
}

for (const key of ['Backspace', 'Delete']) {
  test(`${key} deletes the selected image`, async ({ page }) => {
    await selectImage(page, 'ArrowLeft');
    await page.keyboard.press(key);
    await page.keyboard.type('E');

    await expect.poll(() => items(page)).toEqual(['first', 'severalEparagraphs']);
  });
}
