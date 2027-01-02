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

// The first paragraph, with the image and any line break spelled out.
const paragraphText = (editor) =>
  editor.evaluate((root) => {
    const copy = root.querySelector('p').cloneNode(true);
    copy.querySelector('img')?.closest('[data-lexical-decorator]').replaceWith('[img]');
    copy.querySelectorAll('br').forEach((br) => br.replaceWith('[br]'));
    return copy.textContent;
  });

async function load(page, state) {
  await page.goto('/');
  const editor = page.locator(EDITOR);
  await expect(editor).toBeVisible();
  await editor.evaluate((root, value) => {
    const lexical = root.__lexicalEditor;
    lexical.setEditorState(lexical.parseEditorState(value));
  }, state);
  await page.addStyleTag({ content: `${CHIP} { display: inline-block; padding: 2px 8px; }` });
  return editor;
}

async function selectImage(page, arrow) {
  const editor = await load(page, STATE);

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

    await expect.poll(() => paragraphText(editor)).toBe(expected);
    await expect(page.locator(CHIP)).toHaveCount(1);
  });
}

// Chromium and WebKit put text typed there on the line before the break (#217).
for (const [name, start, expected] of [
  ['mid-line', 'several', 'several[br]XY[img]paragraphs'],
  ['at the start of a paragraph', '', '[br]XY[img]paragraphs'],
]) {
  test(`text typed after Shift+Enter in front of an image ${name} follows the break`, async ({
    page,
  }) => {
    const paragraph = STATE.root.children[0];
    const children = start ? paragraph.children : paragraph.children.slice(1);
    const editor = await load(page, {
      root: block('root', [block('paragraph', children)]),
    });
    const box = await page.locator(CHIP).boundingBox();
    await page.locator(CHIP).click({ position: { x: 3, y: box.height / 2 } });

    await page.keyboard.press('Shift+Enter');
    await expect(editor.locator('br').first()).toBeAttached();
    await page.keyboard.type('XY');

    await expect.poll(() => paragraphText(editor)).toBe(expected);
  });
}

// A Ctrl or Cmd shortcut types nothing, so it must leave the image selected.
test('a copy shortcut keeps the image selected', async ({ page }) => {
  const editor = await selectImage(page, 'ArrowRight');

  await page.keyboard.press('ControlOrMeta+c');

  expect(await selectedCount(editor)).toBe(1);
});

// Deleting by word or by line removes a selected image too (#218). Lexical
// picks the shortcuts from navigator.platform, so the Mac ones need it set.
for (const [keys, platform, undo] of [
  ['Alt+Backspace', 'MacIntel', 'Meta+z'],
  ['Meta+Backspace', 'MacIntel', 'Meta+z'],
  ['Alt+Delete', 'MacIntel', 'Meta+z'],
  ['Control+Backspace', 'Linux x86_64', 'Control+z'],
  ['Control+Delete', 'Linux x86_64', 'Control+z'],
]) {
  test(`${keys} on ${platform} removes a selected image, and undo restores it`, async ({
    page,
  }) => {
    await page.addInitScript((value) => {
      Object.defineProperty(navigator, 'platform', { get: () => value });
    }, platform);
    const editor = await selectImage(page, 'ArrowRight');

    await page.keyboard.press(keys);

    await expect(page.locator(CHIP)).toHaveCount(0);
    await expect.poll(() => paragraphText(editor)).toBe('severalparagraphs');

    await page.keyboard.press(undo);

    await expect.poll(() => paragraphText(editor)).toBe('several[img]paragraphs');
  });
}

// WebKit put the second break before the first, so the caret stayed put (#234).
for (const breaks of [2, 3]) {
  test(`the caret stays in front of an image after ${breaks} line breaks`, async ({ page }) => {
    const editor = await load(page, STATE);
    const box = await page.locator(CHIP).boundingBox();
    await page.locator(CHIP).click({ position: { x: 3, y: box.height / 2 } });

    for (let pressed = 1; pressed <= breaks; pressed += 1) {
      await page.keyboard.press('Shift+Enter');
      await expect(editor.locator('br')).toHaveCount(pressed);
    }
    await page.keyboard.type('XY');

    await expect
      .poll(() => paragraphText(editor))
      .toBe(`several${'[br]'.repeat(breaks)}XY[img]paragraphs`);
  });
}

// The editor's paragraphs as it holds them, with images and breaks spelled out.
const paragraphs = (editor) =>
  editor.evaluate((root) =>
    root.__lexicalEditor
      .getEditorState()
      .toJSON()
      .root.children.map((paragraph) =>
        paragraph.children
          .map((node) => ({ image: '[img]', linebreak: '[br]' })[node.type] ?? node.text)
          .join(''),
      ),
  );

// Backspace (Chromium, WebKit) and Enter (WebKit) acted a line too early (#239).
for (const [key, expected] of [
  ['Backspace', ['several[br]XY[img]paragraphs']],
  ['Enter', ['several[br][br]', 'XY[img]paragraphs']],
]) {
  test(`${key} acts in front of the image after two line breaks`, async ({ page }) => {
    const editor = await load(page, STATE);
    const box = await page.locator(CHIP).boundingBox();
    await page.locator(CHIP).click({ position: { x: 3, y: box.height / 2 } });
    for (let pressed = 1; pressed <= 2; pressed += 1) {
      await page.keyboard.press('Shift+Enter');
      await expect(editor.locator('br')).toHaveCount(pressed);
    }

    await page.keyboard.press(key);
    await page.keyboard.type('XY');

    await expect.poll(() => paragraphs(editor)).toEqual(expected);
  });
}

// After the break was removed, Firefox duplicated text on the next one (#239).
for (const breaks of [1, 2]) {
  test(`Backspace goes on deleting text after ${breaks} line breaks are gone`, async ({ page }) => {
    const editor = await load(page, STATE);
    const box = await page.locator(CHIP).boundingBox();
    await page.locator(CHIP).click({ position: { x: 3, y: box.height / 2 } });
    for (let pressed = 1; pressed <= breaks; pressed += 1) {
      await page.keyboard.press('Shift+Enter');
      await expect(editor.locator('br')).toHaveCount(pressed);
    }

    for (let pressed = 0; pressed <= breaks; pressed += 1) {
      await page.keyboard.press('Backspace');
    }
    await page.keyboard.type('XY');

    await expect.poll(() => paragraphs(editor)).toEqual(['severaXY[img]paragraphs']);
  });
}

// WebKit put what was typed after an image at the end of loaded text before the
// image, and Enter took the image to the new line (#350).
for (const [name, keys, after] of [
  ['typing', ['Q', 'R'], /^text <img>QR$/],
  ['Enter', ['Enter', 'Q'], /^text <img>\|Q$/],
  ['Shift+Enter', ['Shift+Enter', 'Q'], /^text <img><br>Q$/],
]) {
  test(`${name} after an image at the end of a line acts behind it`, async ({ page }) => {
    const src =
      'data:image/gif;base64,R0lGODlhAQABAIAAAP8AAAAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
    const html = `<p>text <img src="${src}" alt="pic" width="20" height="20"></p>`;
    await page.goto(`/?seed=${encodeURIComponent(html)}`);
    const editor = page.locator('.editor-input');
    const line = editor.locator('p').first();
    await expect(line.locator('img')).toBeVisible();

    // Click behind the image.
    const box = await line.boundingBox();
    await line.click({ position: { x: box.width - 5, y: box.height - 5 } });
    await page.waitForTimeout(100);
    for (const key of keys) await page.keyboard.press(key);

    // Text, images and line breaks of each paragraph, paragraphs joined by "|".
    const outline = () =>
      editor.evaluate((root) =>
        [...root.querySelectorAll('p')]
          .map((p) => {
            const walk = (node) => {
              if (node.nodeType === Node.TEXT_NODE) return node.textContent;
              if (node.nodeName === 'IMG') return '<img>';
              // The editor ends a line with a break of its own after an image.
              if (node.nodeName === 'BR') return node.nextSibling ? '<br>' : '';
              return [...node.childNodes].map(walk).join('');
            };
            return walk(p);
          })
          .join('|'),
      );
    await expect.poll(outline).toMatch(after);
  });
}

// Firefox put the caret inside an image after Home, Lexical had no selection
// then, and what was typed was lost (#354).
test('typing after Home in front of an image lands before the image', async ({ page }) => {
  const src = 'data:image/gif;base64,R0lGODlhAQABAIAAAP8AAAAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
  const html = `<p><img src="${src}" alt="pic" width="20" height="20">t</p>`;
  await page.goto(`/?seed=${encodeURIComponent(html)}`);
  const line = page.locator('.editor-input p').first();
  await expect(line.locator('img')).toBeVisible();

  const box = await line.boundingBox();
  await line.click({ position: { x: box.width - 5, y: box.height - 5 } });
  await page.waitForTimeout(100);
  await page.keyboard.press('Home');
  await page.waitForTimeout(100);
  await page.keyboard.type('QR');

  await expect
    .poll(() =>
      line.evaluate((p) => {
        const walk = (node) => {
          if (node.nodeType === Node.TEXT_NODE) return node.textContent;
          if (node.nodeName === 'IMG') return '<img>';
          return [...node.childNodes].map(walk).join('');
        };
        return walk(p);
      }),
    )
    .toBe('QR<img>t');
});

// The same for rules and tables, and for the arrow keys, which also took the
// caret out of the editor altogether (#354).
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAP8AAAAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
const IMAGE_LINE = `<p><img src="${PIXEL}" alt="pic" width="20" height="20"></p>`;
const TABLE = '<table><tbody><tr><td>c1</td></tr></tbody></table>';

for (const [name, html, keys, order] of [
  ['Ctrl+Home with a rule first', '<hr><p>mid</p>', ['ControlOrMeta+Home'], ['Q', 'HR', 'mid']],
  ['Ctrl+End with a rule last', '<p>mid</p><hr>', ['ControlOrMeta+End'], ['mid', 'HR', 'Q']],
  ['Arrow Up to a rule', '<hr><p>mid</p>', ['ArrowUp', 'ArrowUp'], ['Q', 'HR', 'mid']],
  ['Arrow Up past a table', `${TABLE}<p>mid</p>`, Array(4).fill('ArrowUp'), ['Q', 'c1', 'mid']],
  ['Arrow Up to an image', `${IMAGE_LINE}<p>mid</p>`, ['ArrowUp', 'ArrowUp'], ['Q<img>', 'mid']],
  [
    'Arrow Down to an image',
    `<p>mid</p>${IMAGE_LINE}`,
    ['ArrowDown', 'ArrowDown'],
    ['mid', '<img>Q'],
  ],
]) {
  test(`typing after ${name} is kept`, async ({ page }) => {
    await page.goto(`/?seed=${encodeURIComponent(html)}`);
    const editor = page.locator('.editor-input');
    await expect(editor).toContainText('mid');

    await editor.getByText('mid', { exact: true }).click({ delay: 80 });
    await page.waitForTimeout(100);
    for (const key of keys) {
      await page.keyboard.press(key);
      await page.waitForTimeout(100);
    }
    await page.keyboard.type('Q');

    await expect.poll(() => readBlocks(editor)).toEqual(order);
  });
}

// The blocks of the editor, with their images and rules.
function readBlocks(editor) {
  return editor.evaluate((root) => {
    const walk = (node) => {
      if (node.nodeType === Node.TEXT_NODE) return node.textContent;
      if (node.nodeName === 'IMG') return '<img>';
      if (node.nodeName === 'HR') return 'HR';
      return [...node.childNodes].map(walk).join('');
    };
    return [...root.children].map(walk).filter(Boolean);
  });
}

// With Shift the end of the selection goes to the same places (#354).
for (const [name, html, first, keys] of [
  ['Ctrl+Shift+End over a rule', '<p>mid</p><hr>', 'Home', 'ControlOrMeta+Shift+End'],
  ['Ctrl+Shift+Home over a rule', '<hr><p>mid</p>', 'End', 'ControlOrMeta+Shift+Home'],
]) {
  test(`typing after ${name} replaces what is selected`, async ({ page }) => {
    await page.goto(`/?seed=${encodeURIComponent(html)}`);
    const editor = page.locator('.editor-input');
    await expect(editor).toContainText('mid');

    await editor.getByText('mid', { exact: true }).click({ delay: 80 });
    await page.waitForTimeout(100);
    await page.keyboard.press(first);
    await page.waitForTimeout(100);
    await page.keyboard.press(keys);
    await page.waitForTimeout(100);
    await page.keyboard.type('Q');

    await expect(editor).toContainText('Q');
    await expect(editor).not.toContainText('mid');
  });
}

// In text from right to left the left arrow goes forward, and the left half of
// an image is its far side (#357).
const HEBREW_IMAGE = `<img src="${PIXEL}" alt="pic">`;

async function openAt(page, html) {
  await page.goto(`/?seed=${encodeURIComponent(html)}`);
  const editor = page.locator('.editor-input');
  await expect(editor).toContainText('אב');
  await editor.getByText('אב').click({ delay: 80 });
  await page.waitForTimeout(100);
  return editor;
}

async function pressEach(page, keys) {
  for (const key of keys) {
    await page.keyboard.press(key);
    await page.waitForTimeout(100);
  }
}

for (const [half, x, order] of [
  ['left', 8, ['אב<img>Qגד']],
  ['right', 32, ['אבQ<img>גד']],
]) {
  test(`in Hebrew, a click on the ${half} half of an image lands on that side`, async ({
    page,
  }) => {
    const editor = await openAt(page, `<p>אב${HEBREW_IMAGE}גד</p>`);
    // The editor does not keep the size of the image: give it two halves to click.
    await page.addStyleTag({ content: '.editor-input img { width: 40px; height: 20px }' });
    await editor.locator('img').click({ position: { x, y: 10 } });
    await page.waitForTimeout(100);
    await page.keyboard.type('Q');

    await expect.poll(() => readBlocks(editor)).toEqual(order);
  });
}

test('in Hebrew, typing after Shift+Left Arrow onto a rule is kept', async ({ page }) => {
  const editor = await openAt(page, '<p>אב</p><hr>');
  await pressEach(page, ['End', 'Shift+ArrowLeft']);
  await page.keyboard.type('Q');

  await expect(editor).toContainText('Q');
});

test('in Hebrew, Left Arrow goes past an image at the end of a line', async ({ page }) => {
  const editor = await openAt(page, `<p>אב${HEBREW_IMAGE}</p>`);
  await pressEach(page, ['Home', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft']);
  await page.keyboard.type('Q');

  await expect.poll(() => readBlocks(editor)).toEqual(['אב<img>Q']);
});

test('in Hebrew, Left Arrow at the end of a paragraph selects the rule after it', async ({
  page,
}) => {
  const editor = await openAt(page, '<p>אב</p><hr><p>גד</p>');
  await pressEach(page, ['End', 'ArrowLeft', 'Delete']);

  await expect(editor.locator('hr')).toHaveCount(0);
  await expect.poll(() => readBlocks(editor)).toEqual(['אב', 'גד']);
});

// A rule between two languages goes on in the direction that led to it (#357).
for (const [name, html, from, arrow, order] of [
  [
    'Left Arrow from English to Hebrew',
    '<p>אב</p><hr><p>ab</p>',
    'ab',
    'ArrowLeft',
    ['אבQ', 'HR', 'ab'],
  ],
  [
    'Right Arrow from Hebrew to English',
    '<p>ab</p><hr><p>אב</p>',
    'אב',
    'ArrowRight',
    ['abQ', 'HR', 'אב'],
  ],
]) {
  test(`${name} gets past the rule between them`, async ({ page }) => {
    await page.goto(`/?seed=${encodeURIComponent(html)}`);
    const editor = page.locator('.editor-input');
    await expect(editor).toContainText(from);

    await editor.getByText(from, { exact: true }).click({ delay: 80 });
    await page.waitForTimeout(100);
    await pressEach(page, ['Home', arrow, arrow]);
    await page.keyboard.type('Q');

    await expect.poll(() => readBlocks(editor)).toEqual(order);
  });
}

// Safari put a click behind an image at the end of a line in front of it, unless
// the caret was there already (#359).
for (const [name, html] of [
  ['an image', HEBREW_IMAGE],
  ['a linked image', `<a href="https://example.com">${HEBREW_IMAGE}</a>`],
]) {
  test(`after a click elsewhere, a click behind ${name} types behind it`, async ({ page }) => {
    await page.goto(`/?seed=${encodeURIComponent(`<p>mid</p><p>text ${html}</p>`)}`);
    const editor = page.locator('.editor-input');
    const line = editor.locator('p').nth(1);
    await expect(line.locator('img')).toBeVisible();
    await page.addStyleTag({ content: '.editor-input img { width: 20px; height: 20px }' });

    await editor.getByText('mid', { exact: true }).click({ delay: 80 });
    await page.waitForTimeout(100);
    const box = await line.boundingBox();
    await line.click({ position: { x: box.width - 5, y: box.height / 2 }, delay: 80 });
    await page.waitForTimeout(100);
    await page.keyboard.type('Q');

    await expect.poll(() => readBlocks(editor)).toEqual(['mid', 'text <img>Q']);
  });
}
