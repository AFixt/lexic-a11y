// editor.spec.js — E2E smoke tests for the demo app in a real browser
import { expect, test } from '@playwright/test';

import { contrastRatio, expectReadableText, flatten, parseColor } from './contrast.js';

const EDITOR = '.editor-input';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator(EDITOR)).toBeVisible();
});

test.describe('basic editing', () => {
  test('typing inserts text into the editor', async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.keyboard.type('Hello accessible world');

    await expect(page.locator(EDITOR)).toContainText('Hello accessible world');
  });

  test('bold formatting via the toolbar button', async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.keyboard.type('Make me bold');
    await page.keyboard.press('ControlOrMeta+a');

    await page.getByRole('button', { name: 'Bold' }).click();

    await expect(page.locator(`${EDITOR} strong`)).toHaveText('Make me bold');
  });

  test('italic formatting via keyboard shortcut', async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.keyboard.type('Make me italic');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+i');

    await expect(page.locator(`${EDITOR} em`)).toHaveText('Make me italic');
  });

  test('heading formatting produces a semantic h1', async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.keyboard.type('Document title');

    await page.getByRole('button', { name: 'H1' }).click();

    await expect(page.locator(`${EDITOR} h1`)).toHaveText('Document title');
  });

  test('bullet list via the toolbar produces semantic markup', async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.keyboard.type('First item');

    await page.getByRole('button', { name: 'Bullet List' }).click();

    await expect(page.locator(`${EDITOR} ul li`)).toHaveText('First item');
  });

  test('undo restores prior content (keyboard-only)', async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.keyboard.type('Keep me');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Delete');
    await expect(page.locator(EDITOR)).not.toContainText('Keep me');

    await page.keyboard.press('ControlOrMeta+z');

    await expect(page.locator(EDITOR)).toContainText('Keep me');
  });
});

test.describe('code blocks', () => {
  test('Enter inserts a new line inside a code block (issue #81)', async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.getByRole('button', { name: /Code Block/ }).click();
    await page.keyboard.type('const x = 1;');
    await page.keyboard.press('Enter');
    await page.keyboard.type('const y = 2;');

    const block = page.locator(`${EDITOR} code`);
    await expect(block).toContainText('const x = 1;');
    await expect(block).toContainText('const y = 2;');
    // The two statements are on separate lines, not run together
    await expect(block.locator('br')).toHaveCount(1);
  });

  test('Enter on an empty trailing line exits the code block (issue #81)', async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.getByRole('button', { name: /Code Block/ }).click();
    await page.keyboard.type('const x = 1;');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('after the block');

    // The trailing text landed in a paragraph following the block, and the
    // blank lines used to escape were cleaned out of the block itself.
    await expect(page.locator(`${EDITOR} code`)).toHaveText('const x = 1;');
    await expect(page.locator(`${EDITOR} p`).last()).toHaveText('after the block');
  });

  test('Shift+Enter inserts a line break inside a code block (issue #81)', async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.getByRole('button', { name: /Code Block/ }).click();
    await page.keyboard.type('line one');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('line two');

    const block = page.locator(`${EDITOR} code`);
    await expect(block).toContainText('line one');
    await expect(block).toContainText('line two');
    await expect(block.locator('br')).toHaveCount(1);
  });

  test('``` markdown fence converts to a code block (issue #81)', async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.keyboard.type('```js ');
    await page.keyboard.type('const fenced = true;');

    const block = page.locator(`${EDITOR} code`);
    await expect(block).toContainText('const fenced = true;');
    // The literal backticks were consumed by the transformer
    await expect(page.locator(EDITOR)).not.toContainText('```');
  });

  test('code serializes to Markdown output (fences and backticks)', async ({ page }) => {
    // The docs promise code now has a Markdown form; assert the real
    // serialized output, which the jsdom suite cannot (it mocks
    // $convertToMarkdownString).
    await page.getByRole('radio', { name: 'Markdown' }).check();

    await page.locator(EDITOR).click();
    await page.getByRole('button', { name: /Code Block/ }).click();
    await page.keyboard.type('const fenced = true;');

    await expect(page.locator('pre')).toContainText('```');
    await expect(page.locator('pre')).toContainText('const fenced = true;');
  });
});

test.describe('link dialog', () => {
  test('inserts a link through the accessible dialog', async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.keyboard.type('lexical');
    await page.keyboard.press('ControlOrMeta+a');

    await page.getByRole('button', { name: 'Link' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    // Focus moves into the dialog's URL field
    await expect(dialog.getByLabel(/URL/)).toBeFocused();

    await dialog.getByLabel(/URL/).fill('https://lexical.dev');
    await dialog.getByRole('button', { name: 'Insert' }).click();

    await expect(page.locator(`${EDITOR} a[href="https://lexical.dev"]`)).toHaveText('lexical');
  });

  test('Escape closes the dialog', async ({ page }) => {
    await page.getByRole('button', { name: 'Link' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    // Wait for focus to move into the dialog before dismissing it
    await expect(dialog.getByLabel(/URL/)).toBeFocused();

    await page.keyboard.press('Escape');

    await expect(dialog).not.toBeVisible();
  });
});

test.describe('keyboard navigation and ARIA', () => {
  test('a keyboard-only editing journey: type, select, bold, verify state', async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.keyboard.type('Keyboard only');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+b');

    await expect(page.locator(`${EDITOR} strong`)).toHaveText('Keyboard only');
    // Screen-reader-relevant state: the Bold toggle reports pressed
    await expect(page.getByRole('button', { name: 'Bold' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('formatting controls are reachable with the keyboard', async ({ page }) => {
    const bold = page.getByRole('button', { name: 'Bold' });
    await bold.focus();
    await expect(bold).toBeFocused();

    // Move focus off Bold with the keyboard; it must land on another control
    await page.keyboard.press('Tab');
    const focusedLabel = await page.evaluate(
      () => document.activeElement && document.activeElement.getAttribute('aria-label'),
    );
    expect(focusedLabel).not.toBe('Bold');
    expect(focusedLabel).not.toBeNull();
  });

  test('the toolbar exposes the toolbar role with an accessible name', async ({ page }) => {
    const toolbar = page.getByRole('toolbar', { name: 'Editor Toolbar' });
    await expect(toolbar).toBeVisible();
  });
});

test.describe('initial content', () => {
  test('seeds the editor from host-provided HTML (initialValue)', async ({ page }) => {
    const seed = '<h2>Seeded heading</h2><p>Seeded <strong>paragraph</strong></p>';
    await page.goto(`/?seed=${encodeURIComponent(seed)}`);
    await expect(page.locator(EDITOR)).toBeVisible();

    // The HTML is parsed into live, semantic nodes (not pasted as plain text).
    await expect(page.locator(`${EDITOR} h2`)).toHaveText('Seeded heading');
    await expect(page.locator(`${EDITOR} p strong`)).toHaveText('paragraph');
  });

  test('seeded content is editable and emits HTML output', async ({ page }) => {
    await page.goto(`/?seed=${encodeURIComponent('<p>Start</p>')}`);
    await expect(page.locator(`${EDITOR} p`)).toHaveText('Start');

    // Place the caret at the end of the seeded text and keep typing.
    await page.locator(`${EDITOR} p`).click();
    await page.keyboard.press('End');
    await page.keyboard.type(' and more');

    await expect(page.locator(`${EDITOR} p`)).toContainText('Start and more');
    await expect(page.locator('pre')).toContainText('Start and more');
  });
});

// --- Focus indicators (WCAG 2.2 SC 1.4.11 Non-text Contrast) ---
//
// These live here rather than in src/tests/accessibility.test.js because a
// focus indicator is judged from computed CSS, and jsdom loads no stylesheets:
// there, every element looks unstyled. A real browser is the only place this
// can be measured, so the jsdom suite excludes KEYBOARD-01 and defers to these.

/**
 * Read every style that could carry a focus indicator, plus the first opaque
 * background painted behind the element (the backdrop the indicator sits on).
 */
const readIndicator = (page, selector) =>
  page.evaluate((sel) => {
    const element = document.querySelector(sel);
    const styles = getComputedStyle(element);

    // Walk ancestors for the first non-transparent background — that is what a
    // ring drawn outside the element's border box is actually seen against.
    let backdrop = 'rgb(255, 255, 255)';
    for (let node = element.parentElement; node; node = node.parentElement) {
      const background = getComputedStyle(node).backgroundColor;
      const alpha = /rgba?\(([^)]+)\)/.exec(background);
      if (alpha && Number.parseFloat(alpha[1].split(',')[3] ?? '1') !== 0) {
        backdrop = background;
        break;
      }
    }

    return {
      outline: `${styles.outlineStyle} ${styles.outlineWidth} ${styles.outlineColor}`,
      outlineStyle: styles.outlineStyle,
      outlineWidth: styles.outlineWidth,
      outlineColor: styles.outlineColor,
      boxShadow: styles.boxShadow,
      backdrop,
    };
  }, selector);

/**
 * These controls animate with `transition: all 0.2s`, so reading the computed
 * style the instant focus lands catches the indicator mid-animation — a
 * transparent, zero-spread shadow that looks like "no indicator at all". Wait
 * for the element's transitions to finish. Comparing two reads is not enough:
 * on a loaded machine no frame may run between them, so both return the start
 * value (#209).
 */
const settledIndicator = async (page, selector) => {
  await page
    .locator(selector)
    .first()
    .evaluate((element) =>
      Promise.all(element.getAnimations().map((animation) => animation.finished)),
    );
  return readIndicator(page, selector);
};

/**
 * The indicator's own color: whichever of outline / box-shadow the component
 * actually uses. Returns null when neither paints anything.
 */
const indicatorColor = (styles) => {
  if (styles.outlineStyle !== 'none' && Number.parseFloat(styles.outlineWidth) > 0) {
    // A transparent outline is only for Windows contrast themes (#275): in
    // normal colors the box shadow is what shows.
    const outline = parseColor(styles.outlineColor);
    if (outline?.a !== 0) return outline;
  }
  if (styles.boxShadow && styles.boxShadow !== 'none') {
    return parseColor(styles.boxShadow);
  }
  return null;
};

// --- Text colour contrast (WCAG 2.2 SC 1.4.3 Contrast (Minimum)) ---
//
// Like the focus-indicator checks above, these need real computed styles and
// therefore a real browser: jsdom loads no stylesheets, so the jsdom rule
// suite cannot measure contrast at all (issue #84). Each check reads the
// rendered text colour and the first opaque background painted behind it.
// The measuring helpers live in ./contrast.js, shared with theme-contrast.spec.js.

test.describe('allowedFormats', () => {
  // Text, lists and links only — the profile a short-form field restricts to.
  const TEXT_LISTS_LINKS = 'bold,italic,underline,strikethrough,bulletList,numberedList,link';

  test.beforeEach(async ({ page }) => {
    await page.goto(`/?formats=${TEXT_LISTS_LINKS}`);
    await expect(page.locator(EDITOR)).toBeVisible();
  });

  test('renders only the allowed toolbar controls', async ({ page }) => {
    const toolbar = page.getByRole('toolbar');
    const labels = await toolbar
      .locator('.toolbar-group > button')
      .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));

    expect(labels).toEqual([
      'Undo',
      'Redo',
      'Bold',
      'Italic',
      'Underline',
      'Strikethrough',
      'Clear Formatting',
      'Insert Link',
      'Bullet List',
      'Numbered List',
      'Show Help',
    ]);
  });

  test('Ctrl+Shift+M does not open the image dialog', async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.keyboard.press('ControlOrMeta+Shift+M');

    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('typing "# " stays a paragraph when headings are not allowed', async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.keyboard.type('# Not a heading');

    await expect(page.locator(`${EDITOR} h1`)).toHaveCount(0);
    await expect(page.locator(`${EDITOR} p`)).toHaveText('# Not a heading');
  });

  test('allowed Markdown shortcuts still convert', async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.keyboard.type('- Listed');

    await expect(page.locator(`${EDITOR} ul li`)).toHaveText('Listed');
  });

  test('native Ctrl+B does nothing when bold is not allowed', async ({ page }) => {
    await page.goto('/?formats=italic,link');
    await page.locator(EDITOR).click();
    await page.keyboard.type('Not bold');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+b');

    await expect(page.locator(`${EDITOR} strong`)).toHaveCount(0);

    // An allowed native shortcut still applies.
    await page.keyboard.press('ControlOrMeta+i');
    await expect(page.locator(`${EDITOR} em`)).toHaveText('Not bold');
  });

  test('arrow keys walk the reduced toolbar from one tab stop', async ({ page }) => {
    const toolbar = page.getByRole('toolbar');
    await expect(toolbar.locator('.toolbar-group > button[tabindex="0"]')).toHaveCount(1);

    await page.getByRole('button', { name: 'Undo' }).focus();
    await page.keyboard.press('End');
    await expect(page.getByRole('button', { name: 'Show Help' })).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByRole('button', { name: 'Numbered List' })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused();
  });
});

test.describe('text colour contrast (WCAG 2.2 SC 1.4.3)', () => {
  test('every toolbar control has readable text', async ({ page }) => {
    await expectReadableText(page, '.editor-toolbar button');
  });

  test('editor content text is readable', async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.keyboard.type('Readable body text');

    await expectReadableText(page, `${EDITOR} p`);
  });

  test('the placeholder is readable', async ({ page }) => {
    await expectReadableText(page, '.editor-placeholder');
  });

  test('the word count is readable', async ({ page }) => {
    await expectReadableText(page, '.editor-word-count');
  });

  test('code block and inline code text are readable on their backgrounds', async ({ page }) => {
    const seed = '<p>Uses <code>inline()</code> code</p><pre>const block = true;</pre>';
    await page.goto(`/?seed=${encodeURIComponent(seed)}`);
    await expect(page.locator(EDITOR)).toBeVisible();

    await expectReadableText(page, `${EDITOR} .editor-text-code`);
    await expectReadableText(page, `${EDITOR} .editor-code-block`);
  });

  test('link text is readable', async ({ page }) => {
    const seed = '<p><a href="https://example.com">a readable link</a></p>';
    await page.goto(`/?seed=${encodeURIComponent(seed)}`);
    await expect(page.locator(EDITOR)).toBeVisible();

    await expectReadableText(page, `${EDITOR} a`);
  });

  test('dialog labels and inputs are readable', async ({ page }) => {
    await page.getByRole('button', { name: 'Insert Link' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();

    await expectReadableText(page, '.form-group label');
    await expectReadableText(page, '.form-group input');
  });
});

test.describe('focus indicators', () => {
  // Controls that set `outline: none` and paint their own ring. The editing
  // surface is deliberately absent: it is a text box whose focus indication is
  // the caret, not a ring.
  const CONTROLS = [
    {
      name: 'toolbar button',
      selector: '.editor-toolbar button',
      open: async () => {},
    },
    {
      name: 'link dialog input',
      selector: '.form-group input',
      open: async (page) => {
        await page.getByRole('button', { name: 'Insert Link' }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
      },
    },
  ];

  // `step-end` holds the start value for the whole transition, which is what a
  // loaded machine does by chance (#209).
  test('the focus indicator is read after its transition ends', async ({ page }) => {
    await page.addStyleTag({ content: ':root { --lexic-transition: all 1s step-end; }' });
    const selector = '.editor-toolbar button';

    await page.locator(selector).first().focus();
    const focused = await settledIndicator(page, selector);

    expect(indicatorColor(focused)?.a).toBe(1);
  });

  for (const { name, selector, open } of CONTROLS) {
    test(`${name} shows a focus indicator that differs from its resting state`, async ({
      page,
    }) => {
      await open(page);
      const control = page.locator(selector).first();
      const resting = await readIndicator(page, selector);

      await control.focus();
      await expect(control).toBeFocused();
      const focused = await settledIndicator(page, selector);

      // Something must visibly change, and it must be a real indicator rather
      // than only a background/color shift that color-blind users may miss.
      expect(focused.outline !== resting.outline || focused.boxShadow !== resting.boxShadow).toBe(
        true,
      );
      expect(indicatorColor(focused)).not.toBeNull();
    });

    test(`${name} focus indicator meets 3:1 contrast (WCAG 2.2 SC 1.4.11)`, async ({ page }) => {
      await open(page);
      const control = page.locator(selector).first();

      await control.focus();
      await expect(control).toBeFocused();
      const focused = await settledIndicator(page, selector);

      const ring = indicatorColor(focused);
      expect(ring).not.toBeNull();

      const backdrop = parseColor(focused.backdrop);
      // A translucent ring is seen as its flattened composite, not its nominal
      // color — this is where a low-alpha ring fails.
      const ratio = contrastRatio(flatten(ring, backdrop), backdrop);

      expect(
        ratio,
        `focus indicator ${focused.boxShadow || focused.outline} on ${focused.backdrop} is ${ratio.toFixed(2)}:1`,
      ).toBeGreaterThanOrEqual(3);
    });
  }
});

test.describe('heading-button size floor (WCAG very-small-text, #135)', () => {
  const MIN_READABLE_PX = 12;

  const headingButton = (page, name) => page.getByRole('button', { name, exact: true });

  /**
   * The button's rendered size, polled until two reads agree. Under load both
   * reads can return the transition's start value, the race fixed in
   * `settledIndicator` above (#209).
   */
  const settledMetrics = async (page, name) => {
    const read = () =>
      headingButton(page, name).evaluate((el) => ({
        fontSize: Number.parseFloat(getComputedStyle(el).fontSize),
        width: el.getBoundingClientRect().width,
      }));

    let previous = await read();
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await page.waitForTimeout(50);
      const current = await read();
      if (current.fontSize === previous.fontSize && current.width === previous.width) {
        return current;
      }
      previous = current;
    }
    return previous;
  };

  test.beforeEach(async ({ page }) => {
    await page.locator(EDITOR).click();
    await page.keyboard.type('Heading');
  });

  test('an active heading button keeps its own stepped size, not the ambient one', async ({
    page,
  }) => {
    const inactive = await settledMetrics(page, 'H6');
    await headingButton(page, 'H6').click();
    const active = await settledMetrics(page, 'H6');

    await expect(headingButton(page, 'H6')).toHaveAttribute('aria-pressed', 'true');
    // Before #135 this read 16px -- `font-size: inherit` took the ambient size.
    expect(active.fontSize).toBe(inactive.fontSize);
    expect(active.fontSize).toBeGreaterThanOrEqual(MIN_READABLE_PX);
  });

  test('the floor survives being embedded in a small-font container', async ({ page }) => {
    // The scenario the issue is about: a host that puts a small font-size
    // around the toolbar. An `inherit`-sized active button follows it down.
    await page.locator('.editor-toolbar').evaluate((el) => {
      el.parentElement.style.fontSize = '8px';
    });
    await headingButton(page, 'H6').click();

    expect((await settledMetrics(page, 'H6')).fontSize).toBeGreaterThanOrEqual(MIN_READABLE_PX);
  });

  test('activating a heading button does not reflow the toolbar', async ({ page }) => {
    const inactive = await settledMetrics(page, 'H6');
    await headingButton(page, 'H6').click();

    // Measured before #135: 37.3px inactive, 42.5px active.
    expect((await settledMetrics(page, 'H6')).width).toBeCloseTo(inactive.width, 1);
  });
});

// Loading leaves the caret at the end of the text, so a click there moves
// nothing; typing came out plain (#351).
test('typing at the end of loaded bold text stays bold', async ({ page }) => {
  await page.goto(`/?seed=${encodeURIComponent('<p>x <b>bold</b></p>')}`);
  const editor = page.locator('.editor-input');
  await expect(editor).toHaveText('x bold');
  const line = editor.locator('p');
  const box = await line.boundingBox();
  await line.click({ position: { x: box.width - 5, y: box.height / 2 } });
  await page.keyboard.type('er');

  await expect(editor.locator('strong')).toHaveText('bolder');
});

// The headings of the outline sit directly under each other (WCAG 2.5.8, #367).
test('each heading of the outline is at least 24 pixels high', async ({ page }) => {
  await page.goto(`/?seed=${encodeURIComponent('<h1>One</h1><h2>Two</h2>')}`);

  for (const name of [/One/, /Two/]) {
    const heading = page.getByRole('button', { name });
    await expect(heading).toBeVisible();
    const box = await heading.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(24);
  }
});
