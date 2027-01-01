// playwright.config.js
import { defineConfig, devices } from '@playwright/test';

// Only the specs whose behaviour differs by engine.
const otherEngines = [
  'own-clipboard.spec.js',
  'tooltips.spec.js',
  'selected-image-typing.spec.js',
  'tap-after-selection.spec.js',
  'drop.spec.js',
  'drag-text.spec.js',
  'triple-click-cell.spec.js',
  'select-all.spec.js',
  'upward-insert.spec.js',
  'selection-into-table.spec.js',
  'pasted-rule.spec.js',
  'dialog-focus.spec.js',
  'link-dialog.spec.js',
  'block-buttons.spec.js',
  'table-selection.spec.js',
  'copy-cells.spec.js',
  'dialog-fit.spec.js',
  'selected-rule-keys.spec.js',
  'visible-focus.spec.js',
  'cell-formatting.spec.js',
  'joined-words.spec.js',
  'paste-file.spec.js',
  'long-list.spec.js',
  'first-tab.spec.js',
  'host-dialog.spec.js',
  'format-controls.spec.js',
  'image-drop.spec.js',
  'css-reset.spec.js',
  'insert-in-list.spec.js',
  'empty-cell.spec.js',
  'cell-format-buttons.spec.js',
  'empty-list.spec.js',
  'rule-in-selection.spec.js',
  'undo-steps.spec.js',
  'insert-beside-rule.spec.js',
  'insert-at-block-start.spec.js',
  'word-before-break.spec.js',
  'insert-block-at-edge.spec.js',
  'list-shortcuts.spec.js',
];

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4001',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      testMatch: otherEngines,
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      testMatch: otherEngines,
      use: { ...devices['Desktop Safari'] },
    },
  ],
  webServer: {
    command: 'npm start -- --no-open',
    url: 'http://localhost:4001',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
