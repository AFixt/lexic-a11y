// image-drop.spec.js — a file dropped beside the drop zone of Insert Image would
// open in place of the page, so the dialog and its backdrop refuse it (#374).
import { expect, test } from '@playwright/test';

// Whether a file dragged over the element is stopped.
const dragFile = (element) => {
  const data = new DataTransfer();
  data.items.add(new File(['x'], 'a.png', { type: 'image/png' }));
  const event = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data });
  element.dispatchEvent(event);
  return event.defaultPrevented;
};

test('a file dragged beside the drop zone is refused', async ({ page }) => {
  await page.goto('/');
  await page.locator('.editor-input').click();
  await page
    .getByRole('toolbar')
    .getByRole('button', { name: 'Insert Image', exact: true })
    .click();
  const dialog = page.getByRole('dialog');

  for (const target of [dialog.getByRole('heading'), dialog.getByRole('textbox').first()]) {
    expect(await target.evaluate(dragFile)).toBe(true);
  }
});
