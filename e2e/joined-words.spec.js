// joined-words.spec.js — loading and pasting keep apart the words that the HTML
// shows apart (#247).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const HTML =
  '<ul><li><p>one</p><p>two</p></li><li>three<ul><li>in</li></ul>four</li></ul>' +
  '<dl><dt>Term</dt><dd>Text</dd></dl><div>five<div>six</div></div>' +
  '<table><tbody><tr><td><div>seven</div><div>eight</div></td></tr></tbody></table>' +
  '<table><tbody><tr><td>nine</td><td>ten</td></tr></tbody></table>' +
  '<p>see <img src="https://example.com/a.png" alt="x"> here</p>';

// No two words met on screen, and the text beside the image keeps a space.
const check = async (page) => {
  const editor = page.locator(EDITOR);
  await expect(editor).toContainText('eight');
  const text = await editor.innerText();
  for (const joined of ['onetwo', 'threefour', 'TermText', 'fivesix', 'seveneight', 'nineten']) {
    expect(text).not.toContain(joined);
  }
  expect(text).toMatch(/see\s+here/);
};

test('loading keeps words apart', async ({ page }) => {
  await page.goto(`/?seed=${encodeURIComponent(HTML)}`);
  await check(page);
  // Both spaces: one on each side of the image.
  const paragraph = page.locator(`${EDITOR} p`, { hasText: 'here' });
  expect(await paragraph.evaluate((p) => p.textContent)).toBe('see  here');
});

test('pasting keeps words apart', async ({ page }) => {
  await page.goto('/');
  await page.locator(EDITOR).click();
  await page.locator(EDITOR).evaluate((editor, html) => {
    const data = new DataTransfer();
    data.setData('text/html', html);
    data.setData('text/plain', 'x');
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: data });
    editor.dispatchEvent(event);
  }, HTML);
  await check(page);
});

test('cells pasted into a cell stay apart', async ({ page }) => {
  await page.goto(
    `/?seed=${encodeURIComponent('<table><tbody><tr><td>here</td></tr></tbody></table>')}`,
  );
  const cell = page.locator(`${EDITOR} td`);
  await cell.click();
  await page.keyboard.press('End');
  await cell.evaluate((element) => {
    const data = new DataTransfer();
    data.setData('text/html', '<table><tbody><tr><td>n1</td><td>n2</td></tr></tbody></table>');
    data.setData('text/plain', 'x');
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: data });
    element.dispatchEvent(event);
  });
  await expect(cell).toContainText('n2');
  expect(await cell.innerText()).not.toContain('n1n2');
});
