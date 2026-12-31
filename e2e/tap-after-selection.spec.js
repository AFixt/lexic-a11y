// tap-after-selection.spec.js — after a selected image or rule, a tap or an
// instant click into the text puts the caret there (#286).
import { expect, test } from '@playwright/test';

test.use({ hasTouch: true });

const EDITOR = '.editor-input';
const text = (value) => ({ type: 'text', version: 1, text: value });
const paragraph = (...children) => ({ type: 'paragraph', version: 1, children });
const IMAGE = { type: 'image', version: 1, src: '/chart.png', alt: 'Chart', decorative: false };
// A one-pixel PNG.
/* eslint-disable no-secrets/no-secrets */
const PIXEL =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
/* eslint-enable no-secrets/no-secrets */
const STATE = {
  root: {
    type: 'root',
    version: 1,
    children: [
      paragraph(text('before '), IMAGE),
      { type: 'horizontalrule', version: 1 },
      paragraph(text('after')),
    ],
  },
};

// Loaded as editor state: WebKit cannot load an image from initial HTML (#219).
async function load(page) {
  // A picture that loads: a missing one is at times drawn with no size.
  await page.route('**/chart.png', (route) =>
    route.fulfill({ contentType: 'image/png', body: Buffer.from(PIXEL, 'base64') }),
  );
  await page.goto('/');
  const editor = page.locator(EDITOR);
  await expect(editor).toBeVisible();
  await editor.evaluate((root, value) => {
    const lexical = root.__lexicalEditor;
    lexical.setEditorState(lexical.parseEditorState(value));
  }, STATE);
  await page.addStyleTag({ content: `${EDITOR} img { width: 40px; height: 20px; }` });
  await expect(page.locator(`${EDITOR} img`)).toBeVisible();
}

const selectedNodes = (page) =>
  page
    .locator(EDITOR)
    .evaluate((root) => root.__lexicalEditor.getEditorState()._selection?._nodes?.size ?? 0);

// A click selects a rule. An image is reached with the arrow keys.
async function select(page, element) {
  const target = page.locator(`${EDITOR} ${element}`);
  if (element === 'hr') return target.click({ delay: 100 });
  const box = await target.boundingBox();
  await target.click({ position: { x: box.width - 3, y: box.height / 2 }, delay: 100 });
  await page.keyboard.press('ArrowLeft');
}

for (const [name, element] of [
  ['an image', 'img'],
  ['a rule', 'hr'],
]) {
  for (const way of ['tap', 'click']) {
    test(`after ${name} is selected, a ${way} into the text types there`, async ({ page }) => {
      await load(page);
      await select(page, element);
      await expect.poll(() => selectedNodes(page)).toBe(1);
      const after = page.locator(`${EDITOR} > p`).last();
      // At the right edge of the line, so that the caret lands at its end.
      const { width, height } = await after.boundingBox();
      await after[way]({ position: { x: width - 2, y: height / 2 } });
      await page.keyboard.type('Z');
      await expect(after).toHaveText('afterZ');
    });
  }
}
