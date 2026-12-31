// selected-rule-keys.spec.js — keys with a horizontal rule selected change no
// text elsewhere (#278), and "Show in content" moves the focus to the text (#279).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const text = (value) => ({ type: 'text', version: 1, text: value });
const block = (type, children, more) => ({ type, version: 1, children, ...more });
const STATE = {
  root: block('root', [
    block('heading', [text('Title')], { tag: 'h1' }),
    block('paragraph', [text('start')]),
    { type: 'horizontalrule', version: 1 },
    block('paragraph', [
      text('after '),
      { type: 'image', version: 1, src: 'data:,', alt: 'Chart', decorative: false },
    ]),
  ]),
};

// Loaded as editor state: WebKit cannot load an image from initial HTML (#219).
async function load(page) {
  await page.goto('/');
  const editor = page.locator(EDITOR);
  await expect(editor).toBeVisible();
  await editor.evaluate((root, value) => {
    const lexical = root.__lexicalEditor;
    lexical.setEditorState(lexical.parseEditorState(value));
  }, STATE);
}

const blocks = (page) =>
  page
    .locator(`${EDITOR} > *`)
    .evaluateAll((elements) =>
      elements.map((element) => (element.tagName === 'HR' ? '<hr>' : element.textContent.trim())),
    );

// Loaded as in the issue: only then does Chromium type at the start.
async function loadHtml(page) {
  await page.goto(`/?seed=${encodeURIComponent('<h1>Title</h1><p>start</p><hr><p>after</p>')}`);
  await expect(page.locator(`${EDITOR} hr`)).toBeVisible();
}

// Presses of normal length: after a click of 0 ms the browser's caret can arrive
// late, after the rule was selected.
async function selectRule(page) {
  await page.locator(`${EDITOR} hr`).click({ delay: 100 });
  await expect
    .poll(() =>
      page
        .locator(EDITOR)
        .evaluate((root) => root.__lexicalEditor.getEditorState()._selection?._nodes?.size),
    )
    .toBe(1);
}

// A person holds Ctrl down before the other key. Pressed at once, the two
// outrun the caret that Chromium adds for the first (#278).
async function pressAsAPerson(page, combination) {
  const [key, modifier] = combination.split('+').reverse();
  if (modifier) {
    await page.keyboard.down(modifier);
    await page.waitForTimeout(200);
  }
  await page.keyboard.press(key);
  if (modifier) await page.keyboard.up(modifier);
}

for (const key of ['Delete', 'Backspace', 'Control+Delete', 'Control+Backspace']) {
  test(`${key} removes only the selected rule`, async ({ page }) => {
    await loadHtml(page);
    await selectRule(page);
    await pressAsAPerson(page, key);
    await expect.poll(() => blocks(page)).toEqual(['Title', 'start', 'after']);
    // The caret is at the end of the block above.
    await page.keyboard.type('Z');
    await expect.poll(() => blocks(page)).toEqual(['Title', 'startZ', 'after']);
  });
}

// What is typed next shows whether a key moved the caret or typed elsewhere.
for (const key of ['Z', 'Space', 'Enter', 'Shift+Enter']) {
  test(`${key} with a rule selected changes nothing`, async ({ page }) => {
    await loadHtml(page);
    await selectRule(page);
    await page.keyboard.press(key);
    await page.keyboard.type('Z');
    await expect.poll(() => blocks(page)).toEqual(['Title', 'start', '<hr>', 'after']);
  });
}

// What a paste would get. Pasting a rule does nothing on any version.
async function pastedHtml(page) {
  await page.evaluate(() =>
    document.addEventListener(
      'paste',
      (event) => {
        window.pastedHtml = event.clipboardData.getData('text/html');
      },
      true,
    ),
  );
  await page.keyboard.press('Control+v');
  return page.evaluate(() => window.pastedHtml);
}

// A second click selected nothing, and the next key then acted at the start of
// the text (#293).
for (const [way, secondClick] of [
  ['a double click', (rule) => rule.dblclick({ delay: 100 })],
  [
    'a second click',
    async (rule) => {
      await rule.click({ delay: 100 });
      await rule.page().waitForTimeout(700);
      await rule.click({ delay: 100 });
    },
  ],
]) {
  test(`Delete after ${way} on a rule removes the rule and no text`, async ({ page }) => {
    await loadHtml(page);
    await secondClick(page.locator(`${EDITOR} hr`));
    await page.keyboard.press('Delete');
    await expect.poll(() => blocks(page)).toEqual(['Title', 'start', 'after']);
  });
}

test('cut takes the selected rule, and typing goes where it was', async ({ page }) => {
  await loadHtml(page);
  // With the caret in the text first, Lexical's own cut types at the start.
  await page.locator(`${EDITOR} p`).last().click({ delay: 100 });
  await selectRule(page);
  await pressAsAPerson(page, 'Control+x');
  await expect(page.locator(`${EDITOR} hr`)).toHaveCount(0);
  await page.keyboard.type('Z');
  await expect.poll(() => blocks(page)).toEqual(['Title', 'startZ', 'after']);
  expect(await pastedHtml(page)).toBe('<hr>');
});

for (const [name, element] of [
  ['an image', 'img'],
  ['a rule', 'hr'],
]) {
  test(`"Show in content" on ${name} moves the focus to the text`, async ({ page }) => {
    await page.route('**/__a11y-check', (route) =>
      route.fulfill({ json: [{ id: 'one', title: 'Finding', selector: element }] }),
    );
    await load(page);
    await page.getByRole('button', { name: 'Check accessibility' }).click();
    await page.getByRole('button', { name: 'Show in content' }).press('Enter');
    await expect(page.locator(EDITOR)).toBeFocused();
    await page.keyboard.press('Delete');
    await expect(page.locator(`${EDITOR} ${element}`)).toHaveCount(0);
    await expect.poll(async () => (await blocks(page))[0]).toBe('Title');
  });
}
