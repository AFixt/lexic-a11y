// playwright.config.js
import { defineConfig, devices } from '@playwright/test';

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
    // Only the specs whose behaviour differs by engine.
    {
      name: 'firefox',
      testMatch: [
        'own-clipboard.spec.js',
        'tooltips.spec.js',
        'list-shortcuts.spec.js',
        'selected-image-typing.spec.js',
        'tap-after-selection.spec.js',
        'drop.spec.js',
        'triple-click-cell.spec.js',
        'upward-insert.spec.js',
        'selection-into-table.spec.js',
        'pasted-rule.spec.js',
        'dialog-focus.spec.js',
        'link-dialog.spec.js',
        'block-buttons.spec.js',
        'table-selection.spec.js',
        'dialog-fit.spec.js',
        'selected-rule-keys.spec.js',
        'visible-focus.spec.js',
      ],
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      testMatch: [
        'own-clipboard.spec.js',
        'tooltips.spec.js',
        'list-shortcuts.spec.js',
        'selected-image-typing.spec.js',
        'tap-after-selection.spec.js',
        'drop.spec.js',
        'triple-click-cell.spec.js',
        'upward-insert.spec.js',
        'selection-into-table.spec.js',
        'pasted-rule.spec.js',
        'dialog-focus.spec.js',
        'link-dialog.spec.js',
        'block-buttons.spec.js',
        'table-selection.spec.js',
        'dialog-fit.spec.js',
        'selected-rule-keys.spec.js',
        'visible-focus.spec.js',
      ],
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
