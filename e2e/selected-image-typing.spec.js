// selected-image-typing.spec.js — typing with an inline image selected as a node
// (#216). Firefox and WebKit keep no DOM selection then, so no beforeinput
// fires. Runs in all three engines.
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const CHIP = `${EDITOR} img[alt="Paragraph break"]`;

const text = (value) => ({ type: 'text', version: 1, text: value });
const block = (type, children) => ({ type, version: 1, children });
// Loaded as editor state: WebKit cannot load an image from initial HTML (#219).
const STATE = {
  root: block('root', [
    block('paragraph', [
      text('several'),
      { type: 'image', version: 1, src: 'data:,', alt: 'Paragraph break', decorative: false },
      text('paragraphs'),
    ]),
  ]),
};

const selectedCount = (editor) =>
  editor.evaluate((root) => root.__lexicalEditor.getEditorState()._selection?._nodes?.size);

async function selectImage(page, arrow) {
  await page.goto('/');
  const editor = page.locator(EDITOR);
  await expect(editor).toBeVisible();
  await editor.evaluate((root, state) => {
    const lexical = root.__lexicalEditor;
    lexical.setEditorState(lexical.parseEditorState(state));
  }, STATE);
  await page.addStyleTag({ content: `${CHIP} { display: inline-block; padding: 2px 8px; }` });

  // Click near one edge of the image, then arrow across it to select it.
  const box = await page.locator(CHIP).boundingBox();
  const x = arrow === 'ArrowLeft' ? box.width - 3 : 3;
  await page.locator(CHIP).click({ position: { x, y: box.height / 2 } });
  await page.keyboard.press(arrow);
  await expect.poll(() => selectedCount(editor)).toBe(1);
  return editor;
}

for (const [arrow, expected] of [
  ['ArrowLeft', 'severalE[img]paragraphs'],
  ['ArrowRight', 'several[img]Eparagraphs'],
]) {
  test(`typing lands beside an image selected with ${arrow}`, async ({ page }) => {
    const editor = await selectImage(page, arrow);

    await page.keyboard.type('E');

    await expect
      .poll(() =>
        editor.evaluate((root) => {
          const copy = root.querySelector('p').cloneNode(true);
          copy.querySelector('img').replaceWith('[img]');
          return copy.textContent;
        }),
      )
      .toBe(expected);
    await expect(page.locator(CHIP)).toHaveCount(1);
  });
}

// A Ctrl or Cmd shortcut types nothing, so it must leave the image selected.
test('a copy shortcut keeps the image selected', async ({ page }) => {
  const editor = await selectImage(page, 'ArrowRight');

  await page.keyboard.press('ControlOrMeta+c');

  expect(await selectedCount(editor)).toBe(1);
});
