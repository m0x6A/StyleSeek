// StyleSeek – Playwright E2E configuration
// Serves the static frontend from src/ and runs browser tests.

'use strict';

const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',

  // Run tests in parallel for speed
  fullyParallel: true,
  // Fail the build on CI if test.only is accidentally left in
  forbidOnly: !!process.env.CI,
  // Retry once on CI to reduce flakiness
  retries: process.env.CI ? 1 : 0,
  // Use fewer workers on CI
  workers: process.env.CI ? 2 : undefined,

  // Reporters: console list + JUnit XML for CI integration
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['junit', { outputFile: 'reports/e2e-junit.xml' }],
  ],

  use: {
    baseURL: 'http://localhost:3001',
    // Capture screenshot only on failure
    screenshot: 'only-on-failure',
    // Capture trace on first retry
    trace: 'on-first-retry',
  },

  // Start a local static server for the frontend
  webServer: {
    command: 'npx http-server ../src -p 3001 -c-1 --silent',
    url: 'http://localhost:3001',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },

  // Test only in Chromium for speed; add others for full regression
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
