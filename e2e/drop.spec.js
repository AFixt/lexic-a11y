// drop.spec.js — what is dropped on the editor is filtered like a paste (#240).
// Real drags. Runs in all three engines.
import { expect, test } from '@playwright/test';

const EDITOR = '.editor-input';
const HTML =
  '<p><a href="javascript:alert(1)">js</a><img src="https://tracker.example/a.png" alt="t"></p>';

// Every link URL and image the editor holds.
const held = (editor) =>
  editor.evaluate((root) => {
    const found = { links: [], images: 0, text: '' };
    const walk = (node) => {
      if (node.type === 'link') found.links.push(node.url);
      if (node.type === 'image') found.images += 1;
      if (node.type === 'text') found.text += node.text;
      node.children?.forEach(walk);
    };
    walk(root.__lexicalEditor.getEditorState().toJSON().root);
    return found;
  });

// Put a draggable box on the page that hands over the given data, and drag it
// into the editor, as a user drags from another page.
async function dropFromOutside(page, data) {
  await page.goto('/');
  const editor = page.locator(EDITOR);
  await expect(editor).toBeVisible();
  await page.evaluate((values) => {
    const box = document.createElement('div');
    box.id = 'source';
    box.draggable = true;
    box.textContent = 'drag me';
    box.style.cssText = 'position:fixed;top:0;right:0;z-index:99999;padding:20px;background:#fff';
    box.addEventListener('dragstart', (event) => {
      Object.entries(values).forEach(([type, value]) => event.dataTransfer.setData(type, value));
    });
    document.body.append(box);
  }, data);
  await editor.click();
  await page.locator('#source').dragTo(editor);
  return editor;
}

test('dropped HTML loses its script link and its image', async ({ page }) => {
  const editor = await dropFromOutside(page, { 'text/html': HTML, 'text/plain': 'js' });

  await expect.poll(async () => (await held(editor)).text).toContain('js');
  const { links, images } = await held(editor);
  expect(links.filter((url) => url.startsWith('javascript:'))).toEqual([]);
  expect(images).toBe(0);
});

test('dropped Lexical JSON is not imported: another page can write it', async ({ page }) => {
  const forged = JSON.stringify({
    // The editor's own namespace, so Lexical would accept it.
    namespace: 'UserContentEditor',
    nodes: [
      {
        type: 'image',
        version: 1,
        src: 'https://tracker.example/a.png',
        alt: 't',
        decorative: false,
      },
    ],
  });
  const editor = await dropFromOutside(page, {
    'application/x-lexical-editor': forged,
    'text/plain': 'plain words',
  });

  await expect.poll(async () => (await held(editor)).text).toContain('plain words');
  expect((await held(editor)).images).toBe(0);
});
