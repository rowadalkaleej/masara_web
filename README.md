# masara_web

Angular front end for Masara.

## Scripts

| Command              | What it does                                                                            |
| -------------------- | --------------------------------------------------------------------------------------- |
| `npm start`          | Dev server on port 4200; `/api` is proxied to the API on port 5080 (`proxy.conf.json`). |
| `npm test`           | Unit and component tests (Vitest).                                                      |
| `npm run lint`       | ESLint, including module boundaries.                                                    |
| `npm run format`     | Formats every file (Prettier). `npm run format:check` only checks.                      |
| `npm run i18n:check` | Arabic and English have the same translation keys.                                      |
| `npm run e2e`        | Playwright end-to-end suite for the BRD acceptance criteria (`e2e/`).                   |

## End-to-end suite

The suite signs in as the seeded demo users, so it needs the API running with the demo seed:

1. Start the API with `MASARA_SEED_DEMO_PASSWORD` set, and raise the sign-in rate limit for the run
   (`RateLimiting__AuthLogin__PermitLimit=1000`), since the suite signs in more often than the
   production limit allows from one address.
2. Run `MASARA_SEED_DEMO_PASSWORD=<same value> npm run e2e`. The dev server is started if one is not
   already up; set `E2E_BASE_URL` to test another address.

Each run creates its own users and roles with a unique suffix, so it can run again against the same
database.
