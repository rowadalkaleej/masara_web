import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end suite for the BRD acceptance criteria. `npm run e2e:stack` runs it from nothing: it starts a database, the
 * API and the web app, and sets the variables below. For `npm run e2e` against an API of your own, start that API with
 * the demo seed and a higher sign-in limit (RateLimiting__AuthLogin__PermitLimit=1000), or most tests fail with 429, and
 * set MASARA_SEED_DEMO_PASSWORD, MASARA_SEED_ADMIN_EMAIL and MASARA_SEED_ADMIN_PASSWORD on it and here. Parent SMS tests
 * read codes from the API console log named by E2E_API_LOG. Without E2E_BASE_URL, `ng serve` is started unless one is
 * already up.
 */
const givenURL = process.env['E2E_BASE_URL'];
const baseURL = givenURL ?? 'http://localhost:4200';

export default defineConfig({
  testDir: './e2e',
  // Playwright empties this folder at the start, and `npm run e2e:stack` keeps its results beside it.
  outputDir: './test-results/e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  timeout: 60_000,
  use: {
    baseURL,
    trace: 'retain-on-failure',
    locale: 'en-US',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: givenURL
    ? undefined
    : {
        command: 'npx ng serve --port 4200',
        url: baseURL,
        reuseExistingServer: true,
        timeout: 180_000,
      },
});
