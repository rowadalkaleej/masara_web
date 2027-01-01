# masara_web

Angular front end for Masara.

## Scripts

| Command                | What it does                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `npm start`            | Dev server on port 4200; `/api` is proxied to the API on port 5080 (`proxy.conf.json`).                            |
| `npm test`             | Unit and component tests (Vitest).                                                                                 |
| `npm run lint`         | ESLint, including module boundaries.                                                                               |
| `npm run format`       | Formats every file (Prettier). `npm run format:check` only checks.                                                 |
| `npm run i18n:check`   | Arabic and English have the same translation keys.                                                                 |
| `npm run icons:check`  | Every icon that the app names has a file.                                                                          |
| `npm run test:scripts` | Tests of the scripts in `scripts/` (`node --test`).                                                                |
| `npm run test:cleanup` | Checks that `npm run e2e:stack` leaves nothing behind, however it ends.                                            |
| `npm run e2e:stack`    | Playwright end-to-end suite for the BRD acceptance criteria (`e2e/`), with a database and an API made for the run. |
| `npm run e2e`          | The same suite against an API that already runs.                                                                   |

## End-to-end suite

`npm run e2e:stack` runs the suite from nothing. It starts a new PostgreSQL with the demo data, builds the API and the web
app, runs the tests, and removes all of it again, also after Ctrl+C.

It needs:

- Docker, running.
- The .NET SDK that `masara_api` asks for, and a clone of `masara_api` beside this repository.
- The browser of Playwright: `npx playwright install chromium`. For the [other browsers](#other-browsers) also `firefox webkit`.

Options come after `--`:

| Option                | What it does                                                                | Example                                                            |
| --------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| a spec file           | Runs only this file.                                                        | `npm run e2e:stack -- e2e/home.spec.ts`                            |
| `-- <arguments>`      | Gives everything after it to Playwright.                                    | `npm run e2e:stack -- -- --grep "queue home"`                      |
| `--api <folder>`      | Takes the API from another folder than `../masara_api`.                     | `npm run e2e:stack -- --api ../masara_api-fix`                     |
| `--stacks <n>`        | Splits the tests over `n` stacks that run at the same time.                 | `npm run e2e:stack -- --stacks 2`                                  |
| `--set <key>=<value>` | Sets the Global value of a setting before the tests. It can be given again. | `npm run e2e:stack -- --set security.session.idleTimeoutMinutes=5` |
| `--keep`              | Runs no tests and keeps the stack until Ctrl+C, to try something by hand.   | `npm run e2e:stack -- --keep`                                      |

### Other browsers

The suite runs in Chromium. Name a project of `playwright.config.ts` to run it in another one: `firefox`, `webkit` (the engine
of Safari) or `iphone` (WebKit with the screen and the touch of an iPhone). What is marked with the tag `EVERY_BROWSER` of
`e2e/support.ts` passes in all four, and is what runs there every night:

```
npm run e2e:stack -- -- --project=firefox --project=webkit --project=iphone --grep @every-browser
```

On a system that WebKit has no build for, the browsers can run in Playwright's own container. The version in both places is the one
that `npx playwright --version` names:

```
docker run --rm --init --ipc=host --network=host mcr.microsoft.com/playwright:v<version>-noble npx -y playwright@<version> run-server --port 3307 --host 127.0.0.1
PW_TEST_CONNECT_WS_ENDPOINT=ws://127.0.0.1:3307/ npm run e2e:stack -- -- --project=webkit --grep @every-browser
```

Safari needs the app as `e2e:stack` serves it. It keeps no `Secure` cookie from `http://localhost`, so behind `npm start` a reload
signs the person out. `scripts/e2e-stack/web-server.mjs` leaves that word out for Safari.

### How a run behaves

A run waits while another heavy run is going on, in any session on the computer, and while less than 3 GB of memory is free.
It says so and does not give up. The integration tests of `masara_api` in parts take turns with it
(`scripts/test-parts/run.mjs` there). A run with several stacks takes one turn, and a kept stack ends its turn once it is ready.

Every stack has its own database, API and browser, so each one above the first needs its own memory.

The first run builds the whole API, later runs only what changed. For that, the files of the build stay in
`masara-e2e-api-<hash>` in the temp folder of the system, one folder for each API folder. A run removes the builds whose
API folder is gone, as after `git worktree remove`. Older builds, without a file `built-from`, stay until you delete them.
You can delete any of them when no run is going. The PostgreSQL image also stays on the computer.

With `--keep`, the command prints the address of the app and the path of a file with the passwords of the run. A script of
your own reads them with `node --env-file=<path> my-script.mjs`. A kept stack and `npm start` share the cookies of
`localhost`, so signing in to one signs you out of the other: use a private window for one of them.

When a test fails, its trace stays in `test-results/<run id>/`, and the command prints the folder. Open it with
`npx playwright show-trace <trace.zip>`. A trace holds the passwords of its run, which are worth nothing once the run has
ended.

After a change in `scripts/e2e-stack/`, run `npm run test:cleanup`. It runs the real command seven times and ends it
differently each time: the tests pass, a test fails, Ctrl+C, and a kill of the command or of all its processes. Two of
the runs are ended while they build. No container, process or folder of the run may be left after that, except the trace
of the test that failed. It takes 5 to 15 minutes and needs what `npm run e2e:stack` needs. For another API folder:
`npm run test:cleanup -- --api ../masara_api-fix`. CI does not run it. The next run after it builds the API from
nothing.

Each test run creates its own users and roles with a unique suffix, so `npm run e2e` can run again against the same
database. The comment in `playwright.config.ts` says what an API of your own needs for it.
