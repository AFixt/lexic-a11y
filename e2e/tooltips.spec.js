// tooltips.spec.js — toolbar tooltips can be closed and pointed at, and stay in
// the window (WCAG 1.4.13, #301).
import { expect, test } from '@playwright/test';

const BUTTONS = '.editor-toolbar .toolbar-group > button';

const showOn = async (page, button) => {
  await page.mouse.move(2, 700);
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await button.hover();
  await expect(page.getByRole('tooltip')).toBeVisible();
  return page.getByRole('tooltip');
};

test('Escape closes a tooltip while the focus is in the editor', async ({ page }) => {
  await page.goto('/');
  await page.locator('.editor-input').click();
  const tooltip = await showOn(page, page.locator(BUTTONS).first());
  await page.keyboard.press('Escape');
  await expect(tooltip).toHaveCount(0);
});

test('the pointer can move onto a tooltip', async ({ page }) => {
  await page.goto('/');
  const tooltip = await showOn(page, page.locator(BUTTONS).first());
  const box = await tooltip.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  // Longer than the time the pointer has to get there.
  await page.waitForTimeout(400);
  await expect(tooltip).toBeVisible();
  await page.mouse.move(2, 700);
  await expect(tooltip).toHaveCount(0);
});

test('a tooltip follows its button when the page scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 300 });
  await page.goto('/');
  const button = page.locator(BUTTONS).first();
  const tooltip = await showOn(page, button);
  const gap = async () => (await tooltip.boundingBox()).y - (await button.boundingBox()).y;
  const before = await gap();
  await page.evaluate(() => {
    document.body.style.minHeight = '2000px';
    window.scrollBy(0, 30);
  });
  await expect.poll(gap).toBeCloseTo(before, 0);
});

for (const width of [1280, 640, 320]) {
  test(`every tooltip is inside a window ${width} px wide`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 720 });
    await page.goto('/');
    const buttons = page.locator(BUTTONS);
    const boxes = await buttons.evaluateAll((all) =>
      all.map((b) => b.getBoundingClientRect().toJSON()),
    );
    const rows = [...new Set(boxes.map((b) => Math.round(b.top)))].sort((a, b) => a - b);
    const covering = [];
    for (let i = 0; i < boxes.length; i += 1) {
      const tip = await (await showOn(page, buttons.nth(i))).boundingBox();
      expect(tip.x).toBeGreaterThanOrEqual(0);
      expect(tip.x + tip.width).toBeLessThanOrEqual(width);
      const hides = boxes.some((b) => {
        const x = b.left + b.width / 2;
        const y = b.top + b.height / 2;
        return x > tip.x && x < tip.x + tip.width && y > tip.y && y < tip.y + tip.height;
      });
      if (hides) covering.push(rows.indexOf(Math.round(boxes[i].top)));
    }
    // The pointer can rest on a tooltip, so it must not sit on a button. In a
    // wrapped toolbar that holds for the first and the last row only.
    expect(covering.filter((row) => row === 0 || row === rows.length - 1)).toEqual([]);
  });
}

test('a click on a tooltip keeps the focus, and the next button starts empty', async ({ page }) => {
  await page.goto('/');
  const editor = page.locator('.editor-input');
  await editor.click();
  const buttons = page.locator(BUTTONS);
  const tooltip = await showOn(page, buttons.nth(0));
  await tooltip.click();
  await expect(editor).toBeFocused();

  const first = await tooltip.textContent();
  await buttons.nth(1).hover();
  // Before the next text is due, the first one is gone.
  await expect(page.getByRole('tooltip').filter({ hasText: first })).toHaveCount(0, {
    timeout: 200,
  });
});
