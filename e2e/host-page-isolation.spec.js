// host-page-isolation.spec.js — the editor's stylesheet leaves the host page's own
// elements alone, and still styles its own (INV-490).
import { expect, test } from '@playwright/test';

const HOST = `
  <div class="form-group"><label>Host label</label><input value="host"></div>
  <kbd>K</kbd>`;
const PARTS = ['.form-group', '.form-group label', '.form-group input', 'kbd'];

// The styles of each host element. The editor's own --lexic-* values inherit
// everywhere and paint nothing outside it.
const styles = (page) =>
  page.evaluate((parts) => {
    const read = (el) => {
      const cs = getComputedStyle(el);
      return Object.fromEntries(
        [...cs]
          .filter((name) => !name.startsWith('--lexic-'))
          .map((name) => [name, cs.getPropertyValue(name)]),
      );
    };
    return parts.map((part) => read(document.querySelector(`#host ${part}`)));
  }, PARTS);

for (const colorScheme of ['light', 'dark']) {
  test(`a host form and kbd look the same with the stylesheet as without it (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/');
    await expect(page.locator('.editor-input')).toBeVisible();
    await page.evaluate((html) => {
      const host = document.createElement('div');
      host.id = 'host';
      host.style.cssText = '--background: rgb(1, 2, 3); position: fixed; top: 0; width: 300px';
      host.innerHTML = html;
      document.body.append(host);
      document.documentElement.style.setProperty('--text-color', 'rgb(4, 5, 6)');
    }, HOST);
    const withSheet = await styles(page);
    const removed = await page.evaluate(() => {
      const own = [...document.querySelectorAll('style')].filter((el) =>
        el.textContent.includes('.editor-input'),
      );
      for (const el of own) el.remove();
      return own.length;
    });
    expect(removed).toBe(1);
    expect(withSheet).toEqual(await styles(page));
  });
}

test("a host's own --background and --text-color do not reach the editor", async ({ page }) => {
  await page.goto('/');
  const colours = () =>
    page.locator('.editor-input').evaluate((el) => {
      const cs = getComputedStyle(el);
      return [cs.color, getComputedStyle(el.closest('.editor-container')).backgroundColor];
    });
  const before = await colours();
  await page.addStyleTag({ content: ':root { --background: red; --text-color: red; }' });
  expect(await colours()).toEqual(before);
});

test('the dialog fields and the help keys keep their styles', async ({ page }) => {
  await page.goto('/');
  await page.locator('.editor-input').click();
  await page.keyboard.press('ControlOrMeta+k');
  await expect(page.locator('.link-dialog .form-group input').first()).toHaveCSS(
    'padding',
    '8px 12px',
  );
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+d');
  await expect(page.locator('.editor-docs-content kbd').first()).toHaveCSS('padding', '3px 6px');
});
