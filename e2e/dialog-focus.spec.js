// dialog-focus.spec.js — a dialog keeps the focus and gives it back (#245), and
// the shortcuts act only on keys pressed in the editor (#246).
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const SEED = '<p>alpha gamma</p>';
const DIALOGS = ['Insert Link', 'Insert Image', 'Insert Table'];

const open = async (page) => {
  await page.goto(`/?seed=${encodeURIComponent(SEED)}`);
  await expect(page.locator(EDITOR)).toContainText('alpha');
};

const button = (page, name) => page.getByRole('toolbar').getByRole('button', { name, exact: true });

// The dialog takes the focus after a moment.
const openDialog = async (page, name) => {
  await button(page, name).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.link-dialog input:focus')).toHaveCount(1);
};

const selectFirstWord = async (page) => {
  await page.locator(EDITOR).click();
  await page.keyboard.press('Home');
  for (let i = 0; i < 'alpha'.length; i += 1) await page.keyboard.press('Shift+ArrowRight');
};

// `shown` is what the dialog must say first. The editor learns of a new caret
// a moment after the browser moves it, so open again until it has.
const submitLink = async (page, shown, url, text) => {
  await expect(async () => {
    // Only an open dialog: in the text, Lexical blurs the editor on Escape.
    if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
    await page.keyboard.press('Control+k');
    await expect(page.locator('#link-text')).toHaveValue(shown, { timeout: 500 });
  }).toPass();
  await page.locator('#link-url').fill(url);
  await page.locator('#link-text').fill(text);
  await page.getByRole('dialog').getByRole('button', { name: 'Insert' }).click();
};

for (const name of DIALOGS) {
  test(`${name}: Escape and Cancel give the focus back to the button`, async ({ page }) => {
    await open(page);
    await openDialog(page, name);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(button(page, name)).toBeFocused();

    await openDialog(page, name);
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
    await expect(button(page, name)).toBeFocused();
  });

  test(`${name}: Tab stays in the dialog`, async ({ page }) => {
    await open(page);
    await openDialog(page, name);
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let i = 0; i < 10; i += 1) {
        await page.keyboard.press(key);
        await expect(page.locator('.link-dialog :focus')).toHaveCount(1);
      }
    }
  });
}

test('a dialog opened from the text gives the focus back to the text', async ({ page }) => {
  await open(page);
  await page.locator(EDITOR).click();
  await page.keyboard.press('Control+k');
  await expect(page.locator('#link-url')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator(EDITOR)).toBeFocused();
});

test('the Text field is applied to a selection, to a link and at the caret', async ({ page }) => {
  await open(page);
  const link = page.locator(`${EDITOR} a`);

  await selectFirstWord(page);
  await submitLink(page, 'alpha', 'https://example.com/1', 'beta');
  await expect(link).toHaveText('beta');
  await expect(page.locator(EDITOR)).toHaveText('beta gamma');

  await link.click();
  await submitLink(page, 'beta', 'https://example.com/2', 'delta');
  await expect(link).toHaveText('delta');
  await expect(link).toHaveAttribute('href', 'https://example.com/2');
  await expect(page.locator(EDITOR)).toHaveText('delta gamma');

  await page.locator(EDITOR).click();
  await page.keyboard.press('End');
  await submitLink(page, '', 'https://example.com/3', 'epsilon');
  await expect(link).toHaveText(['delta', 'epsilon']);
});

test('the help is a dialog: it takes the focus, keeps it and gives it back', async ({ page }) => {
  await open(page);
  const help = page.getByRole('dialog', { name: 'Editor Shortcuts' });
  const close = help.getByRole('button', { name: 'Close documentation' });
  const toggle = button(page, 'Show Help');

  await page.locator(EDITOR).click();
  await page.keyboard.press('Control+d');
  await expect(close).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(help).toHaveCount(0);
  await expect(page.locator(EDITOR)).toBeFocused();

  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await close.click();
  // Seen to fail now and then on GitHub: say what has the focus then (#395).
  await expect
    .poll(() =>
      page.evaluate(() => {
        const { tagName, className } = document.activeElement;
        const label = document.activeElement.getAttribute('aria-label');
        const help = document.querySelector('.editor-docs-overlay') ? 'open' : 'closed';
        return `${label ?? `${tagName}.${className}`}, help ${help}`;
      }),
    )
    .toBe('Show Help, help closed');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

test('a closed link dialog keeps nothing', async ({ page }) => {
  await open(page);
  await openDialog(page, 'Insert Link');
  await page.locator('#link-url').fill('https://example.com');
  await page.locator('#link-text').fill('old');
  await page.keyboard.press('Escape');
  await openDialog(page, 'Insert Link');
  await expect(page.locator('#link-url')).toHaveValue('');
  await expect(page.locator('#link-text')).toHaveValue('');
});

test('a shortcut pressed in the host page leaves the editor alone', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const input = document.createElement('input');
    input.id = 'host-field';
    document.body.prepend(input);
  });
  await page.locator(EDITOR).click();
  await page.locator('#host-field').focus();
  for (const key of ['Control+Shift+Q', 'Control+k', 'Control+d']) await page.keyboard.press(key);
  await expect(page.locator(`${EDITOR} blockquote`)).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.editor-docs-overlay')).toHaveCount(0);

  // The same key still works in the editor, and the help closes from inside.
  await page.locator(EDITOR).click();
  await page.keyboard.press('Control+Shift+Q');
  await expect(page.locator(`${EDITOR} blockquote`)).toHaveCount(1);
  await page.keyboard.press('Control+d');
  await page.getByRole('button', { name: 'Close documentation' }).focus();
  await page.keyboard.press('Control+d');
  await expect(page.locator('.editor-docs-overlay')).toHaveCount(0);
});

test('new Text keeps the image of a link, and a new link sends no referrer', async ({ page }) => {
  const seed =
    '<p><a href="https://example.com/">one<img src="https://example.com/a.png" alt="x"></a></p><p>two</p>';
  await page.goto(`/?seed=${encodeURIComponent(seed)}`);
  const links = page.locator(`${EDITOR} a`);

  await links.getByText('one').click();
  await submitLink(page, 'one', 'https://example.com/', 'uno');
  await expect(links).toHaveText('uno');
  await expect(links.locator('img')).toHaveCount(1);

  await page.locator(`${EDITOR} p`).filter({ hasText: 'two' }).click();
  await page.keyboard.press('End');
  await submitLink(page, '', 'https://example.org/', 'new');
  await expect(links.filter({ hasText: 'new' })).toHaveAttribute('rel', 'noreferrer');
});

test('shortcuts do nothing from inside a dialog', async ({ page }) => {
  await open(page);
  const quote = page.locator(`${EDITOR} blockquote`);

  await page.locator(EDITOR).click();
  await page.keyboard.press('Control+k');
  await expect(page.locator('#link-url')).toBeFocused();
  await page.keyboard.press('Control+Shift+q');
  await expect(page.locator('#link-url')).toBeFocused();
  await expect(quote).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator(EDITOR)).toBeFocused();

  await page.keyboard.press('Control+d');
  const close = page.getByRole('button', { name: 'Close documentation' });
  await expect(close).toBeFocused();
  await page.keyboard.press('Control+Shift+q');
  await expect(close).toBeFocused();
  await expect(quote).toHaveCount(0);
  await page.keyboard.press('Control+d');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('keys in the help leave the text behind it alone', async ({ page }) => {
  await open(page);
  const help = page.getByRole('dialog', { name: 'Editor Shortcuts' });
  const close = help.getByRole('button', { name: 'Close documentation' });

  await selectFirstWord(page);
  const text = await page.locator(EDITOR).innerText();
  await page.keyboard.press('Control+d');
  await expect(close).toBeFocused();
  for (const key of ['Control+x', 'Control+b', 'Backspace', 'z', 'Control+a']) {
    await page.keyboard.press(key);
  }
  await expect(page.locator(EDITOR)).toHaveText(text, { useInnerText: true });
  await expect(close).toBeFocused();

  // The selection comes back: typing replaces the word that was selected.
  await page.keyboard.press('Escape');
  await expect(page.locator(EDITOR)).toBeFocused();
  await page.keyboard.type('omega');
  await expect(page.locator(EDITOR)).toContainText('omega');
  await expect(page.locator(EDITOR)).not.toContainText('alpha');
});
