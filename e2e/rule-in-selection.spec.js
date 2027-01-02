// rule-in-selection.spec.js — a selection that holds a horizontal rule: the
// command changes every block with text, and leaves the rule (#417).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';

const shapeOf = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const shape = (node) => {
      if (node.type === 'text') return node.text;
      if (node.type === 'horizontalrule') return 'hr';
      const type = node.type === 'heading' ? node.tag : node.type;
      return `${type}[${(node.children ?? []).map(shape).join('|')}]`;
    };
    return root.__lexicalEditor.getEditorState().toJSON().root.children.map(shape).join(' ');
  });

async function selectAll(page, content) {
  await page.goto(`/?seed=${encodeURIComponent(content)}`);
  await page.locator(EDITOR).getByText('aa', { exact: true }).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

const button = (name) => (page) => page.getByRole('button', { name, exact: true }).click();

const COMMANDS = [
  ['the heading button', button('H2'), 'h2'],
  ['the heading shortcut', (page) => page.keyboard.press('ControlOrMeta+Alt+2'), 'h2'],
  ['the quote button', button('Blockquote'), 'quote'],
  ['the code button', button('Code Block'), 'code'],
];

// The blocks of each content that hold text, and where the rules stand
const CONTENTS = [
  ['a list, a rule, a paragraph', '<ul><li>aa</li><li>a2</li></ul><hr><p>bb</p>', 'aa a2 hr bb'],
  [
    'a list, a paragraph, a rule, a paragraph',
    '<ul><li>aa</li></ul><p>x</p><hr><p>bb</p>',
    'aa x hr bb',
  ],
  ['a list and a rule', '<ul><li>aa</li></ul><hr>', 'aa hr'],
  ['two paragraphs around a rule', '<p>aa</p><hr><p>bb</p>', 'aa hr bb'],
  ['a paragraph, a rule and a list', '<p>aa</p><hr><ul><li>bb</li></ul>', 'aa hr bb'],
];

for (const [command, run, type] of COMMANDS) {
  for (const [what, content, blocks] of CONTENTS) {
    test(`${command} over ${what} changes each block and keeps the rule`, async ({ page }) => {
      await selectAll(page, content);

      await run(page);

      const wanted = blocks
        .split(' ')
        .map((block) => (block === 'hr' ? 'hr' : `${type}[${block}]`))
        .join(' ');
      await expect.poll(() => shapeOf(page)).toBe(wanted);
    });
  }
}

for (const [what, content, blocks] of CONTENTS) {
  test(`Clear Formatting over ${what} keeps the text and the rule`, async ({ page }) => {
    const errors = [];
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    const bold = content.replace(/(aa|a2|bb|x)</g, '<strong>$1</strong><');
    await selectAll(page, bold);

    await button('Clear Formatting')(page);

    const wanted = blocks
      .split(' ')
      .map((block) => (block === 'hr' ? 'hr' : `paragraph[${block}]`))
      .join(' ');
    await expect.poll(() => shapeOf(page)).toBe(wanted);
    await expect(page.locator(`${EDITOR} strong`)).toHaveCount(0);
    expect(errors.filter((text) => text.includes('formatting'))).toEqual([]);
  });
}

// A heading may hold no rule: it goes between two of them.
for (const [what, content] of [
  ['a list item', '<ul><li>aa<hr>bb</li></ul>'],
  ['a quote', '<blockquote>aa<hr>bb</blockquote>'],
]) {
  test(`a heading of ${what} that holds a rule puts the rule between two`, async ({ page }) => {
    await selectAll(page, content);

    await button('H2')(page);

    await expect.poll(() => shapeOf(page)).toBe('h2[aa] hr h2[bb]');
  });

  test(`a heading at a caret in ${what} that holds a rule does the same`, async ({ page }) => {
    await page.goto(`/?seed=${encodeURIComponent(content)}`);
    await page.locator(EDITOR).getByText('aa', { exact: true }).click();

    await button('H2')(page);

    await expect.poll(() => shapeOf(page)).toBe('h2[aa] hr h2[bb]');
  });
}
