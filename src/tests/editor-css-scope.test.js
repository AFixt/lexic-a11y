import fs from 'node:fs';
import path from 'node:path';

// The stylesheet is loaded into the host's own page, so nothing in it may reach
// an element or a custom property the editor does not own (INV-490).
const css = fs
  .readFileSync(path.join(__dirname, '..', 'styles', 'Editor.css'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const selectors = [...css.matchAll(/([^{}]+)\{/g)]
  .map((match) => match[1].trim())
  .filter((selector) => !selector.startsWith('@'));

describe('Editor.css stays inside the editor', () => {
  it('reads the stylesheet', () => {
    expect(selectors.length).toBeGreaterThan(100);
  });

  it('names every custom property --lexic-*', () => {
    const names = [...css.matchAll(/(?<![\w-])--[a-z][\w-]*/g)].map((match) => match[0]);
    expect(names.length).toBeGreaterThan(100);
    expect(names.filter((name) => !name.startsWith('--lexic-'))).toEqual([]);
  });

  it('has no selector without a class, apart from the theme blocks', () => {
    const bare = selectors.filter((selector) => !selector.includes('.'));
    expect([...new Set(bare)].sort()).toEqual([
      ':root', // prefers-reduced-motion: one custom property
      ":root,\n[data-theme='light']",
      ":root:not([data-theme='light'])",
      "[data-theme='dark']",
    ]);
  });

  it('styles .form-group only inside its own dialogs', () => {
    const groups = selectors.filter((selector) => selector.includes('.form-group'));
    expect(groups.length).toBeGreaterThan(0);
    expect(groups.filter((s) => !s.startsWith(':where(.link-dialog) .form-group'))).toEqual([]);
  });
});
