// code-block-exit.spec.js — ArrowDown leads out of a code block that ends
// the document (INV-560). Keyboard only, in a real browser.
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const SEED = '<p>Before</p><pre>one<br>two</pre>';

const blocks = (page) =>
  page
    .locator(`${EDITOR} > *`)
    .evaluateAll((els) => els.map((el) => `${el.localName}:${el.innerText.trim()}`));

// Lexical learns where the caret went from `selectionchange`, which arrives after
// the key press returns. No person types that fast, but Playwright does.
async function press(page, key) {
  await page.keyboard.press(key);
  await page.waitForTimeout(100);
}

async function open(page, seed) {
  await page.goto(`/?seed=${encodeURIComponent(seed)}`);
  await expect(page.locator(`${EDITOR} code`)).toBeVisible();
  await page.locator(EDITOR).focus();
  await press(page, 'ControlOrMeta+a');
  await press(page, 'ArrowRight');
}

test('ArrowDown at the end of the block, then typing, writes a paragraph after it', async ({
  page,
}) => {
  await open(page, SEED);
  await press(page, 'ArrowDown');
  await page.keyboard.type('After');
  expect(await blocks(page)).toEqual(['p:Before', 'code:one\ntwo', 'p:After']);
});

test('ArrowUp then ArrowDown moves within the block before leaving it', async ({ page }) => {
  await open(page, SEED);
  await press(page, 'ArrowUp');
  await press(page, 'ArrowDown');
  await page.keyboard.type('!');
  expect(await blocks(page)).toEqual(['p:Before', 'code:one\ntwo!']);
  await press(page, 'ArrowDown');
  await page.keyboard.type('After');
  expect(await blocks(page)).toEqual(['p:Before', 'code:one\ntwo!', 'p:After']);
});

test('Shift+ArrowDown selects and adds nothing', async ({ page }) => {
  await open(page, SEED);
  await press(page, 'Shift+ArrowDown');
  expect(await blocks(page)).toEqual(['p:Before', 'code:one\ntwo']);
});

test('one undo removes the paragraph that leaving added', async ({ page }) => {
  await open(page, SEED);
  await press(page, 'ArrowDown');
  expect(await blocks(page)).toEqual(['p:Before', 'code:one\ntwo', 'p:']);
  await press(page, 'ControlOrMeta+z');
  expect(await blocks(page)).toEqual(['p:Before', 'code:one\ntwo']);
});

test('with a paragraph after the block, ArrowDown moves into it and adds none', async ({
  page,
}) => {
  await open(page, `${SEED}<p>next</p>`);
  await press(page, 'ArrowUp');
  await press(page, 'ArrowDown');
  expect(await blocks(page)).toEqual(['p:Before', 'code:one\ntwo', 'p:next']);
});
