// inline-image-typing.spec.js — typing beside a selected inline image (INV-474).
//
// A host can seed an inline image that never loads (AFixt Investigator's
// paragraph-break placeholder renders as its alt text). Clicking it selects it
// as a node; Lexical's NodeSelection ignores typed text, so the browser
// inserted it wherever the DOM caret was: the start of the document.
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const CHIP = `${EDITOR} img[alt="Paragraph break"]`;
// A src that never loads, styled the way Investigator styles its placeholder.
const SEED =
  '<ul><li>first</li><li>several<img src="afixt-adf-media:%7B%7D" alt="Paragraph break">paragraphs</li></ul>';
const CHIP_STYLE = `${CHIP} { display: inline-block; padding: 2px 8px; border: 1px dashed currentcolor; }`;

async function itemTexts(page) {
  return page.locator(`${EDITOR} li`).allTextContents();
}

test.beforeEach(async ({ page }) => {
  await page.goto(`/?seed=${encodeURIComponent(SEED)}`);
  await page.addStyleTag({ content: CHIP_STYLE });
  await expect(page.locator(CHIP)).toBeVisible();
});

// Click inside the chip, near one edge.
async function clickChip(page, side) {
  const box = await page.locator(CHIP).boundingBox();
  const x = side === 'left' ? 3 : box.width - 3;
  await page.locator(CHIP).click({ position: { x, y: box.height / 2 } });
}

test('clicking the right half of an inline image, then typing, inserts after it', async ({
  page,
}) => {
  await clickChip(page, 'right');
  await page.keyboard.type('W');

  expect(await itemTexts(page)).toEqual(['first', 'severalWparagraphs']);
  await expect(page.locator(CHIP)).toHaveCount(1);
  const html = await page.locator(EDITOR).innerHTML();
  expect(html.indexOf('Paragraph break')).toBeLessThan(html.indexOf('Wparagraphs'));
});

test('clicking the left half of an inline image, then typing, inserts before it', async ({
  page,
}) => {
  await clickChip(page, 'left');
  await page.keyboard.type('V');

  expect(await itemTexts(page)).toEqual(['first', 'severalVparagraphs']);
  const html = await page.locator(EDITOR).innerHTML();
  // indexOf is -1 when absent, which would read as 'before': require it first.
  expect(html).toContain('severalV<');
  expect(html.indexOf('severalV')).toBeLessThan(html.indexOf('Paragraph break'));
});

test('ArrowLeft across an inline image, then typing, inserts before it', async ({ page }) => {
  // Caret right after the image, at the start of "paragraphs".
  await clickChip(page, 'right');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.type('Y');

  expect(await itemTexts(page)).toEqual(['first', 'severalYparagraphs']);
  await expect(page.locator(CHIP)).toHaveCount(1);
  const html = await page.locator(EDITOR).innerHTML();
  // indexOf is -1 when absent, which would read as 'before': require it first.
  expect(html).toContain('severalY<');
  expect(html.indexOf('severalY')).toBeLessThan(html.indexOf('Paragraph break'));
});

test('typing elsewhere is unaffected', async ({ page }) => {
  await page.locator(EDITOR).getByText('first', { exact: true }).click();
  await page.keyboard.type('!');

  const [first, second] = await itemTexts(page);
  expect(first.replace('!', '')).toBe('first');
  expect(second).toBe('severalparagraphs');
});
