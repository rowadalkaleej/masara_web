import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

/** The demo user who may change Global settings, as in e2e/support.ts. */
const AHMED = 'ahmed@demo.masara.local';

/** The command that builds the API into `program`. It keeps its files in `artifacts`, and writes nothing to `folder`. */
export function apiBuild(folder, artifacts, program) {
  return {
    command: 'dotnet',
    args: [
      ...['publish', join(folder, 'src', 'Api'), '--configuration', 'Release'],
      ...['--artifacts-path', artifacts, '--output', program, '--disable-build-servers'],
    ],
    options: {
      // The SDK is chosen by the global.json of the folder in which dotnet starts.
      cwd: folder,
      env: {
        ...process.env,
        MSBUILDDISABLENODEREUSE: '1',
        MSBUILDUSESERVER: '0',
        DOTNET_CLI_USE_MSBUILD_SERVER: '0',
      },
    },
  };
}

/** `folder` is a folder of the run for the files of this API, `web` the address at which its users open the app. */
export function apiEnvironment({ connection, secrets, folder, web }) {
  return {
    ASPNETCORE_ENVIRONMENT: 'Development',
    ConnectionStrings__DefaultConnection: connection,
    RateLimiting__AuthLogin__PermitLimit: '1000',
    JwtSettings__Key: secrets.jwtKey,
    MASARA_SEED_ADMIN_EMAIL: secrets.adminEmail,
    MASARA_SEED_ADMIN_PASSWORD: secrets.adminPassword,
    MASARA_SEED_DEMO_PASSWORD: secrets.demoPassword,
    Files__Local__Root: join(folder, 'files'),
    ErasureLedger__Root: join(folder, 'erasure-ledger'),
    // .NET looks here for the developer's user secrets, which would change the run.
    APPDATA: join(folder, 'appdata'),
    // The links in its messages open the app of this stack.
    App__WebBaseUrl: web,
    Cors__AllowedOrigins__0: web,
    // Without a mail server the API sends no email. It logs only the recipient and the subject.
    Email__Smtp__Host: '',
  };
}

/** Waits until the API of `child`, which writes to `log`, listens and is healthy. Answers with its address. */
export async function waitForApi(child, log) {
  let end;
  child.ended.then(
    (code) => (end = `ended with exit code ${code} before it listened`),
    (error) => (end = `did not start: ${error.message}`),
  );
  const deadline = Date.now() + 300_000;
  for (;;) {
    const address = /Now listening on: (http:\/\/127\.0\.0\.1:\d+)/.exec(
      await readFile(log, 'utf8'),
    )?.[1];
    if (address) {
      const health = await fetch(`${address}/health`);
      if (health.ok) return address;
      throw new Error(`is not healthy: ${health.status} ${await health.text()}`);
    }
    if (end) throw new Error(end);
    if (Date.now() > deadline) throw new Error('does not listen after 5 minutes');
    await sleep(200);
  }
}

/** Sets the Global values of `settings` the way a person with the right to do so does. */
export async function applySettings(web, settings, password) {
  if (!settings.length) return;
  const login = await send(`${web}/api/v1/identity/auth/login`, 'POST', { email: AHMED, password });
  if (!login.ok) throw new Error(`The API refused the sign-in of ${AHMED}: ${await answer(login)}`);
  const { accessToken } = await login.json();

  for (const { key, value } of settings) {
    const path = `/api/v1/configuration/settings/${encodeURIComponent(key)}/global`;
    const response = await send(web + path, 'PUT', { value }, accessToken);
    if (!response.ok) {
      const given = JSON.stringify(value);
      throw new Error(`The API refused --set ${key}=${given}: ${await answer(response)}`);
    }
  }
}

const send = (url, method, body, token) =>
  fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });

const answer = async (response) => `${response.status} ${await response.text()}`;
