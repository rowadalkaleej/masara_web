import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end suite for the BRD acceptance criteria. It needs the API running with the demo seed
 * (MASARA_SEED_DEMO_PASSWORD set on the API and here); `ng serve` is started unless one is already up.
 * Set MASARA_SEED_ADMIN_EMAIL and MASARA_SEED_ADMIN_PASSWORD here too. The suite signs in far more than 10 times a
 * minute, so start the API with a higher sign-in limit (RateLimiting__AuthLogin__PermitLimit=1000), or most tests
 * fail with 429. Parent SMS tests read codes from the API console log named by E2E_API_LOG.
 */
const baseURL = process.env['E2E_BASE_URL'] ?? 'http://localhost:4200';

export default defineConfig({
  testDir: './e2e',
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
  webServer: {
    command: 'npx ng serve --port 4200',
    url: baseURL,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
