// saved-text.spec.js — an address, a caption or an alternative text is content:
// saving writes it as it is, in each browser's own way of writing HTML.
import { expect, test } from '@playwright/test';

const ADDRESS = 'https://x.test/?class=';
const AFTER_LINK = 'one"A" data-mark="1" y';
const ALT = '<p id="a"> <a class="b"> <th data-mark="2">';
const LINK = `<a href="${ADDRESS}">${AFTER_LINK}</a>`;
const SEED = `<table><caption>${LINK}</caption><tbody><tr><td>c</td></tr></tbody></table><p>${LINK}</p><img src="/x.png" alt="${ALT.replaceAll('"', '&quot;')}"><p>END</p>`;

async function savedFrom(page, seed) {
  await page.goto(`/?seed=${encodeURIComponent(seed)}`);
  const output = page.locator('h2 + pre');
  await expect(output).toContainText('END');
  return output.textContent();
}

// What the saved HTML says: its links, its images and every attribute it has.
const read = (page, html) =>
  page.evaluate((source) => {
    const { body } = new DOMParser().parseFromString(source, 'text/html');
    return {
      links: [...body.querySelectorAll('a')].map((a) => [a.getAttribute('href'), a.textContent]),
      alt: body.querySelector('img').getAttribute('alt'),
      names: [...body.querySelectorAll('*:not(span)')].flatMap((element) =>
        element.getAttributeNames().map((name) => `${element.localName} ${name}`),
      ),
    };
  }, html);

test('addresses, a caption and an alternative text are saved as they are', async ({ page }) => {
  const first = await savedFrom(page, SEED);
  const saved = await read(page, first);

  expect(saved.links).toEqual([
    [ADDRESS, AFTER_LINK],
    [ADDRESS, AFTER_LINK],
  ]);
  expect(saved.alt).toBe(ALT);
  expect(saved.names.filter((name) => !/^(a href|img src|img alt)$/.test(name))).toEqual([]);

  // Loaded again, the saved HTML says the same.
  expect(await read(page, await savedFrom(page, first))).toEqual(saved);
});
