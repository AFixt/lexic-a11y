// insert-at-link-edge.spec.js — a rule or table inserted at the start or end of a
// link leaves the link whole, in its place (#404, #422).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';

const shapeOf = (page) =>
  page.locator(EDITOR).evaluate((root) => {
    const shape = (node) => {
      if (node.type === 'text') return node.text;
      if (node.type === 'horizontalrule') return 'hr';
      if (node.type === 'table') return 'table';
      const names = { paragraph: 'p', listitem: 'li', link: 'a' };
      const type = node.type === 'heading' ? node.tag : (node.listType ?? node.type);
      return `${names[type] ?? type}[${(node.children ?? []).map(shape).join('|')}]`;
    };
    return root.__lexicalEditor.getEditorState().toJSON().root.children.map(shape).join(' ');
  });

const settle = (page) =>
  page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );

const button = (page, name) => page.getByRole('button', { name, exact: true });

const A = '<a href="https://e.example/">bb</a>';

// Put the caret into the link `bb`, and move it with `moves`.
async function caretAtLink(page, content, moves) {
  await page.goto(`/?seed=${encodeURIComponent(content)}`);
  await page.locator(EDITOR).getByText('bb', { exact: true }).click();
  for (const move of moves) await page.keyboard.press(move);
  await settle(page);
}

// From the middle of `bb`, where the click lands. Firefox keeps the caret in the
// link there; Chromium and WebKit move it to the end of the text in front.
const INSIDE = ['ArrowLeft'];
const INSERT = {
  hr: (page) => button(page, 'Insert Horizontal Rule').click(),
  table: async (page) => {
    await button(page, 'Insert Table').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Insert' }).click();
  },
};

// `NEW` stands for the rule or table.
const CASES = [
  ['the start of a link in a line', `<p>aa ${A} cc</p>`, INSIDE, 'p[aa ] NEW p[a[bb]| cc]'],
  [
    'the start of a line that starts with a link',
    `<p>${A} cc</p>`,
    ['Home'],
    'p[] NEW p[a[bb]| cc]',
  ],
  ['the start of a link that is all of the line', `<p>${A}</p>`, ['Home'], 'p[] NEW p[a[bb]]'],
  [
    'the end of a line that ends with a link',
    `<p>aa ${A}</p><p>end</p>`,
    ['End'],
    'p[aa |a[bb]] NEW p[] p[end]',
  ],
  [
    'the end of a line that is a link only',
    `<p>${A}</p><p>end</p>`,
    ['End'],
    'p[a[bb]] NEW p[] p[end]',
  ],
  [
    'the end of a link in a line',
    `<p>aa ${A} cc</p>`,
    ['End', ...Array(3).fill('ArrowLeft')],
    'p[aa |a[bb]] NEW p[ cc]',
  ],
  [
    'the start of a link in a list item',
    `<ul><li>aa ${A}</li></ul>`,
    INSIDE,
    'bullet[li[aa ]] NEW bullet[li[a[bb]]]',
  ],
];

for (const [what, content, moves, wanted] of CASES) {
  for (const [name, insert] of Object.entries(INSERT)) {
    test(`a ${name} at ${what} leaves the link whole`, async ({ page }) => {
      await caretAtLink(page, content, moves);

      await insert(page);

      await expect.poll(() => shapeOf(page)).toBe(wanted.replace('NEW', name));
    });
  }
}
