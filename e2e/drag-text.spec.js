// drag-text.spec.js — dragging selected text inside the editor moves it (#303).
// Real drags. Runs in all three engines.
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';

// The middle of a word on screen, and the point just after it.
const placeOf = (page, word) =>
  page.locator(EDITOR).evaluate((root, text) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const start = walker.currentNode.data.indexOf(text);
      if (start >= 0) {
        const range = document.createRange();
        range.setStart(walker.currentNode, start);
        range.setEnd(walker.currentNode, start + text.length);
        const { x, y, width, height } = range.getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2, after: x + width + 1 };
      }
    }
    throw new Error(`no ${text}`);
  }, word);

// Double-click a word and drag it to just after another one.
async function drag(page, word, target) {
  const from = await placeOf(page, word);
  await page.mouse.dblclick(from.x, from.y);
  // A third click in a row would select the line.
  await page.waitForTimeout(600);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  const to = await placeOf(page, target);
  await page.mouse.move(to.after, to.y, { steps: 10 });
  await page.mouse.up();
}

const lines = (page) => page.locator(`${EDITOR} > p`).allTextContents();

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.locator(EDITOR).click();
  await page.keyboard.type('alpha bravo charlie');
  await page.keyboard.press('Enter');
  await page.keyboard.type('delta echo foxtrot');
});

const BEFORE = ['alpha bravo charlie', 'delta echo foxtrot'];

for (const [name, word, target, after] of [
  ['down a paragraph', 'bravo', 'echo', ['alpha  charlie', 'delta echobravo foxtrot']],
  ['up a paragraph', 'echo', 'alpha', ['alphaecho bravo charlie', 'delta  foxtrot']],
  ['later in its line', 'alpha', 'charlie', [' bravo charliealpha', 'delta echo foxtrot']],
  ['earlier in its line', 'charlie', 'alpha', ['alphacharlie bravo ', 'delta echo foxtrot']],
]) {
  test(`a word moves ${name}, and one undo takes it back`, async ({ page }) => {
    await drag(page, word, target);

    await expect.poll(() => lines(page)).toEqual(after);
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => lines(page)).toEqual(BEFORE);
  });
}

test('a bold word moves later in its line', async ({ page }) => {
  const from = await placeOf(page, 'bravo');
  await page.mouse.dblclick(from.x, from.y);
  // The editor learns of the new selection a moment after the browser makes it.
  await page.waitForTimeout(150);
  await page.keyboard.press('ControlOrMeta+b');
  await expect(page.locator(`${EDITOR} strong`)).toHaveText('bravo');
  await page.waitForTimeout(600);

  await drag(page, 'bravo', 'charlie');

  await expect.poll(() => lines(page)).toEqual(['alpha  charliebravo', 'delta echo foxtrot']);
  await expect(page.locator(`${EDITOR} strong`)).toHaveText('bravo');
});

test('a word dropped on itself stays', async ({ page }) => {
  await drag(page, 'bravo', 'bra');

  await expect.poll(() => lines(page)).toEqual(BEFORE);
});

const seed = (page, html) => page.goto(`/?seed=${encodeURIComponent(html)}`);

test('a link moves to another paragraph, and stays a link', async ({ page }) => {
  await seed(
    page,
    '<p>alpha <a href="https://example.com/">bravo</a> charlie</p><p>delta echo foxtrot</p>',
  );
  await expect(page.locator(`${EDITOR} a`)).toHaveText('bravo');

  await drag(page, 'bravo', 'echo');

  await expect.poll(() => lines(page)).toEqual(['alpha  charlie', 'delta echobravo foxtrot']);
  await expect(page.locator(`${EDITOR} > p:nth-of-type(2) a`)).toHaveText('bravo');
  await expect(page.locator(`${EDITOR} a`)).toHaveAttribute('href', 'https://example.com/');
});

test('a word moves into a table cell', async ({ page }) => {
  await seed(
    page,
    '<p>alpha bravo charlie</p><table><tbody><tr><td>echo</td></tr></tbody></table>',
  );
  await expect(page.locator(`${EDITOR} td`)).toHaveText('echo');

  await drag(page, 'bravo', 'echo');

  await expect(page.locator(`${EDITOR} td`)).toHaveText('echobravo');
  await expect(page.locator(`${EDITOR} > p`).first()).toHaveText('alpha  charlie');
});

// Select from the start of one word to the end of another, and drag that.
async function dragRange(page, first, last, target) {
  await page.locator(EDITOR).evaluate(
    (root, [a, b]) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const ends = {};
      while (walker.nextNode()) {
        const { data } = walker.currentNode;
        if (data.includes(a)) ends.start ??= [walker.currentNode, data.indexOf(a)];
        if (data.includes(b)) ends.end ??= [walker.currentNode, data.indexOf(b) + b.length];
      }
      window.getSelection().setBaseAndExtent(...ends.start, ...ends.end);
    },
    [first, last],
  );
  await page.waitForTimeout(600);
  const from = await placeOf(page, first);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  const to = await placeOf(page, target);
  await page.mouse.move(to.after, to.y, { steps: 10 });
  await page.mouse.up();
}

const blocks = (page) => page.locator(`${EDITOR} > *`).allTextContents();
const LINK = '<a href="https://example.com/">bravo</a>';

for (const [name, html, word, target, after] of [
  [
    'into bold text',
    '<p>alpha <strong>bolder</strong></p><p>delta</p>',
    'delta',
    'bold',
    ['alpha bolddeltaer', ''],
  ],
  [
    'into a list item',
    '<p>alpha bravo</p><ul><li>echo</li></ul>',
    'bravo',
    'echo',
    ['alpha ', 'echobravo'],
  ],
  [
    'as the only word of its paragraph',
    '<p>alpha</p><p>delta echo</p>',
    'alpha',
    'echo',
    ['', 'delta echoalpha'],
  ],
  ['into a link', `<p>alpha ${LINK}</p><p>delta</p>`, 'delta', 'bra', ['alpha bradeltavo', '']],
]) {
  test(`a word moves ${name}`, async ({ page }) => {
    await seed(page, html);
    await expect.poll(() => blocks(page)).not.toEqual(['']);

    await drag(page, word, target);

    await expect.poll(() => blocks(page)).toEqual(after);
  });
}

test('a formatted word moves into a code block as text alone', async ({ page }) => {
  await seed(page, '<p>alpha <strong>bravo</strong></p><pre>echo</pre>');
  await expect(page.locator(`${EDITOR} code`)).toHaveText('echo');

  await drag(page, 'bravo', 'echo');

  await expect(page.locator(`${EDITOR} > code`)).toHaveText('echobravo');
  await expect(page.locator(`${EDITOR} code strong`)).toHaveCount(0);
});

test('a part of a link moves', async ({ page }) => {
  await seed(page, '<p>alpha <a href="https://example.com/">bravocharlie</a></p><p>delta</p>');
  await expect(page.locator(`${EDITOR} a`)).toHaveText('bravocharlie');

  await dragRange(page, 'charlie', 'charlie', 'delta');

  await expect.poll(() => blocks(page)).toEqual(['alpha bravo', 'deltacharlie']);
});

test('a selection over two paragraphs moves', async ({ page }) => {
  await seed(page, '<p>alpha bravo</p><p>delta echo</p><p>golf</p>');
  await expect(page.locator(`${EDITOR} > p`)).toHaveCount(3);

  await dragRange(page, 'bravo', 'delta', 'golf');

  await expect.poll(() => blocks(page)).toEqual(['alpha  echo', 'golfbravo', 'delta']);
});

test('a selection with a list between keeps every word once', async ({ page }) => {
  await seed(page, '<p>alpha bravo</p><ul><li>one</li></ul><p>delta echo</p><p>golf</p>');
  await expect(page.locator(`${EDITOR} li`)).toHaveCount(1);

  await dragRange(page, 'bravo', 'delta', 'golf');

  await expect.poll(async () => (await blocks(page)).join('|')).toMatch(/golfbravo/);
  const all = (await blocks(page)).join(' ');
  for (const word of ['alpha', 'bravo', 'one', 'delta', 'echo', 'golf']) {
    expect(all.split(word)).toHaveLength(2);
  }
});

test('with Ctrl the word is copied', async ({ page }) => {
  const from = await placeOf(page, 'bravo');
  await page.mouse.dblclick(from.x, from.y);
  await page.waitForTimeout(600);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.keyboard.down('Control');
  const to = await placeOf(page, 'echo');
  await page.mouse.move(to.after, to.y, { steps: 10 });
  await page.mouse.up();
  await page.keyboard.up('Control');

  await expect.poll(() => lines(page)).toEqual([BEFORE[0], 'delta echobravo foxtrot']);
});

// The editor kept the colour, so the move does too.
test('a coloured word keeps its colour', async ({ page }) => {
  // The colour picker is opt-in.
  await page.goto('/?formats=textColor');
  await page.locator(EDITOR).click();
  await page.keyboard.type(BEFORE[0]);
  await page.keyboard.press('Enter');
  await page.keyboard.type(BEFORE[1]);
  const from = await placeOf(page, 'bravo');
  await page.mouse.dblclick(from.x, from.y);
  await page.getByRole('combobox', { name: 'Text colour' }).selectOption('#bf2600');
  const colored = page.locator(`${EDITOR} span[style*="color"]`);
  await expect(colored).toHaveText('bravo');
  await page.waitForTimeout(600);

  await drag(page, 'bravo', 'echo');

  await expect.poll(() => lines(page)).toEqual(['alpha  charlie', 'delta echobravo foxtrot']);
  await expect(colored).toHaveText('bravo');
});
