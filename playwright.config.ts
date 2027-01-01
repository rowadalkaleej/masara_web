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

/**
 * Without `--project` only Chromium runs. A worker reads this file again without the arguments of the command, so it gets all
 * of them.
 */
const isProjectGiven = process.argv.some((argument) => argument.startsWith('--project'));
const isWorker = process.env['TEST_WORKER_INDEX'] !== undefined;

const chromium = { name: 'chromium', use: { ...devices['Desktop Chrome'] } };
/** `webkit` is the engine of Safari, and `iphone` the same one with the size, the touch and the name of an iPhone. */
const others = [
  { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  { name: 'iphone', use: { ...devices['iPhone 15'] } },
];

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
  projects: isProjectGiven || isWorker ? [chromium, ...others] : [chromium],
  webServer: givenURL
    ? undefined
    : {
        command: 'npx ng serve --port 4200',
        url: baseURL,
        reuseExistingServer: true,
        timeout: 180_000,
      },
});
