// Runs the browser tests from nothing: a database, the API and the web app are made for the run and removed after it.
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { closeSync, existsSync, openSync, realpathSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { constants, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { apiBuild, apiEnvironment, applySettings, waitForApi } from './api.mjs';
import { USAGE, UsageError, readArguments } from './args.mjs';
import {
  artifactsFolder,
  artifactsName,
  emptyArtifacts,
  isUnfinished,
  markBuild,
  removeOldBuilds,
  unmarkBuild,
} from './artifacts.mjs';
import { createCleanup } from './cleanup.mjs';
import { IMAGE, createDatabase, hasImage } from './database.mjs';
import { holdsTrace, removeFolder } from './folders.mjs';
import { hideSecrets } from './hide-secrets.mjs';
import { acquireLock, takeTurn } from './lock.mjs';
import { endTrees, output, start } from './processes.mjs';
import { serveWeb } from './web-server.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const PLAYWRIGHT = join(ROOT, 'node_modules/@playwright/test/cli.js');
const ANGULAR = join(ROOT, 'node_modules/@angular/cli/bin/ng.js');

const options = readOptions();
const run = randomBytes(4).toString('hex');
const temp = join(tmpdir(), `masara-e2e-${run}`);
const results = join(ROOT, 'test-results', run);

/** The end satisfies the API's password rules, whatever the random part holds. */
const newPassword = () => `${randomBytes(18).toString('base64url')}aA1!`;
const secrets = {
  adminEmail: 'admin@masara.test',
  adminPassword: newPassword(),
  demoPassword: newPassword(),
  databasePassword: newPassword(),
  jwtKey: randomBytes(48).toString('hex'),
};

const cleanup = createCleanup();
const processes = [];
const guardStarter = start(process.execPath, [join(import.meta.dirname, 'start-guard.mjs'), run], {
  detached: true,
  stdio: ['ignore', 'ignore', 'ignore', 'pipe'],
});
const guardStarted = once(guardStarter, 'exit');
const guardPipe = guardStarter.stdio[3];
const tellGuard = (note) => guardPipe.write(`${JSON.stringify(note)}\n`);

let testsFailed = false;
let interrupted = false;
let kept = false;
let ending;

function readOptions() {
  try {
    const read = readArguments(process.argv.slice(2));
    read.api = resolve(ROOT, read.api);
    if (!existsSync(join(read.api, 'src', 'Api'))) {
      throw new UsageError(`${read.api} is not a clone of masara_api. Name its folder with --api.`);
    }
    // One spelling for a folder, so that all runs with this API share the files of its build.
    read.api = realpathSync.native(read.api);
    return read;
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(`${error.message}\n\n${USAGE}`);
    process.exit(2);
  }
}

/** The API's log may hold any of its settings. */
function withoutSecrets(text) {
  const { adminEmail, ...hidden } = secrets;
  return hideSecrets(text, Object.values(hidden));
}

const say = (text) => console.log(withoutSecrets(text));
const complain = (text) => console.error(withoutSecrets(text));

/**
 * Starts a process that the cleanup and the guard know of. Its output goes to the file `log`, or else to pipes.
 * `child.ended` answers with its exit code.
 */
function launch(command, args, { log, ...options } = {}) {
  cleanup.assertNotBegun();
  const file = log && openSync(log, 'a');
  const startedFrom = Date.now();
  const child = start(command, args, {
    stdio: file ? ['ignore', file, file] : ['ignore', 'pipe', 'pipe'],
    ...options,
  });
  if (file) closeSync(file);

  child.ended = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 1));
  });
  child.ended.catch(() => {});

  if (child.pid) {
    // Only now is there an id to register. No signal is handled between the start and this line.
    const root = { pid: child.pid, startedFrom, startedTo: Date.now() };
    processes.push(root);
    tellGuard({ process: root });
    child.on('exit', () => {
      root.endedAt = Date.now();
      tellGuard({ process: root });
    });
  }
  return child;
}

async function lastLines(log) {
  const lines = (await readFile(log, 'utf8')).trimEnd().split(/\r?\n/);
  return lines.slice(-40).join('\n');
}

async function build(what, command, args, options) {
  const log = join(temp, `${what}.log`);
  const startedAt = Date.now();
  const code = await launch(command, args, { ...options, log }).ended;
  if (code !== 0) throw new Error(`The ${what} build failed:\n${await lastLines(log)}`);
  say(`Built the ${what} in ${seconds(startedAt)}.`);
}

const seconds = (since) => `${((Date.now() - since) / 1000).toFixed(1)} s`;

async function pullImage() {
  if (await hasImage()) return;
  say(`Pulling ${IMAGE}.`);
  const log = join(temp, 'pull.log');
  const code = await launch('docker', ['pull', '--quiet', IMAGE], { log }).ended;
  if (code !== 0) throw new Error(`Docker could not pull ${IMAGE}:\n${await lastLines(log)}`);
}

/** With `--shard`, Playwright takes a filter that matches no test at all for an empty shard, and passes. */
async function assertTestsMatch() {
  const child = launch(process.execPath, [PLAYWRIGHT, 'test', ...options.playwright, '--list'], {
    cwd: ROOT,
  });
  let printed = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8').on('data', (chunk) => (printed += chunk));
  }
  if ((await child.ended) !== 0) throw new Error(printed.trim());
}

/** Runs with the same API share the files of its build, so they build one after the other. */
async function buildApi(program) {
  const artifacts = artifactsFolder(options.api);
  const release = await acquireLock(artifactsName(options.api), {
    onWait: () => say('Waiting for another run that builds the API.'),
  });
  // A run whose build fails or is interrupted keeps the lock until it ends, after its processes.
  cleanup.assertNotBegun();
  if (isUnfinished(artifacts)) {
    say('The last build of the API did not finish, so this one starts from an empty folder.');
    await emptyArtifacts(artifacts);
    cleanup.assertNotBegun();
  }
  await markBuild(artifacts, { api: options.api, temp });

  const { command, args, options: spawnOptions } = apiBuild(options.api, artifacts, program);
  await build('API', command, args, spawnOptions);
  await unmarkBuild(artifacts);
  await release();
}

/** A failure does not stop the run, for the next one tries again. */
async function tidyBuilds() {
  const { removed, failures } = await removeOldBuilds();
  for (const api of removed) say(`Removed the kept build of ${api}, which is gone.`);
  for (const { name, error } of failures) {
    complain(`Could not remove the old build ${name}: ${error.message}`);
  }
}

async function prepare() {
  const image = pullImage();
  const program = join(temp, 'api');
  const web = join(temp, 'web');

  const apiBuilt = buildApi(program);
  const webBuilt = build(
    'web app',
    process.execPath,
    [ANGULAR, 'build', '--configuration', 'production', '--output-path', web],
    { cwd: ROOT, env: { ...process.env, NG_CLI_ANALYTICS: 'false' } },
  );

  const startStack = async ({ number, database }) => {
    await image;
    cleanup.assertNotBegun();
    const [connection] = await Promise.all([database.start(), apiBuilt]);
    const server = await serveWeb(join(web, 'browser'));
    const { address, log } = await startApi(number, connection, program, server.address);
    server.forwardTo(address);
    await webBuilt;
    await applySettings(server.address, options.settings, secrets.demoPassword);
    say(`Stack ${number} is ready at ${server.address}.`);
    return {
      number,
      variables: {
        E2E_BASE_URL: server.address,
        E2E_API_LOG: log,
        MASARA_SEED_ADMIN_EMAIL: secrets.adminEmail,
        MASARA_SEED_ADMIN_PASSWORD: secrets.adminPassword,
        MASARA_SEED_DEMO_PASSWORD: secrets.demoPassword,
      },
    };
  };
  const [, , , ...stacks] = await Promise.all([
    tidyBuilds(),
    apiBuilt,
    webBuilt,
    ...databases.map(startStack),
  ]);
  return stacks;
}

async function startApi(number, connection, program, web) {
  const log = join(temp, `api-${number}.log`);
  const child = launch('dotnet', ['Api.dll', '--urls', 'http://127.0.0.1:0'], {
    cwd: program,
    log,
    env: {
      ...childEnvironment(),
      ...apiEnvironment({ connection, secrets, folder: join(temp, `api-${number}`), web }),
    },
  });
  let address;
  try {
    address = await waitForApi(child, log);
  } catch (error) {
    throw new Error(`The API of stack ${number} ${error.message}.\n${await lastLines(log)}`, {
      cause: error,
    });
  }
  // Its log is removed with the run, so this is the only sign of an API that fell over under the tests.
  child.ended.then(async (code) => {
    if (cleanup.begun) return;
    const lines = await lastLines(log);
    complain(`The API of stack ${number} ended with exit code ${code} during the run.\n${lines}`);
  });
  return { address, log };
}

/** What a process leaves in its temp folder when it is killed goes with the run, as a browser's profile. */
const childEnvironment = () => {
  const folder = join(temp, 'tmp');
  return { ...process.env, TEMP: folder, TMP: folder, TMPDIR: folder };
};

async function runTests({ number, variables }) {
  const many = options.stacks > 1;
  const child = launch(
    process.execPath,
    [
      ...[PLAYWRIGHT, 'test', ...options.playwright],
      ...['--output', join(results, `stack-${number}`)],
      ...(many ? [`--shard=${number}/${options.stacks}`, '--pass-with-no-tests'] : []),
    ],
    {
      cwd: ROOT,
      env: {
        ...childEnvironment(),
        ...(process.stdout.isTTY && !process.env.NO_COLOR && { FORCE_COLOR: '1' }),
        ...variables,
      },
    },
  );
  for (const [stream, print] of [
    [child.stdout, say],
    [child.stderr, complain],
  ]) {
    createInterface({ input: stream }).on('line', (line) =>
      print(many ? `[stack ${number}] ${line}` : line),
    );
  }
  return child.ended;
}

async function keepOpen({ variables }) {
  const file = join(temp, 'stack.env');
  await writeFile(file, '', { mode: 0o600 });
  if (process.platform === 'win32') {
    const { USERDOMAIN, USERNAME } = process.env;
    const grant = `${USERDOMAIN}\\${USERNAME}:F`;
    await output('icacls', [file, '/inheritance:r', '/grant:r', grant]);
  }
  const lines = Object.entries(variables).map(([name, value]) => `${name}='${value}'\n`);
  await writeFile(file, lines.join(''));

  say(`
The app is at ${variables.E2E_BASE_URL}
A script of your own gets the address and the passwords from a file:
  node --env-file="${file}" my-script.mjs
Ctrl+C ends the stack and removes all of it, this file too.`);
  await new Promise(() => {});
}

async function removeResults() {
  // An interrupted run may already hold the trace of a test that failed.
  if (testsFailed || (interrupted && (await holdsTrace(results)))) {
    if (existsSync(results)) say(`The traces are in ${results}`);
    return;
  }
  await removeFolder(results);
}

/** Removes everything and ends the runner. The first call decides the exit code. */
function end(code) {
  return (ending ??= (async () => {
    const failures = await cleanup.run();
    for (const { name, error } of failures) complain(`Could not remove ${name}: ${error.message}`);
    if (failures.length) {
      complain('A process in the background tries it once more.');
    } else {
      await new Promise((resolve) => guardPipe.end('{"done":true}\n', resolve));
    }
    for (const stream of [process.stdout, process.stderr]) {
      await new Promise((resolve) => stream.write('', resolve));
    }
    process.exit(code);
  })());
}

// A closed terminal or a guard that is gone must not end the runner before its cleanup.
for (const stream of [process.stdout, process.stderr, guardPipe]) stream.on('error', () => {});

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
  process.on(signal, () => {
    if (ending) return complain('Still removing what the run started.');
    interrupted = true;
    say('Stopping. Removing what the run started.');
    end(kept ? 0 : 128 + constants.signals[signal]);
  });
}
process.on('uncaughtException', (error) => {
  complain(error.stack);
  end(1);
});

say(`Run ${run} with the API in ${options.api}`);

tellGuard({ folder: temp });
tellGuard({ results });
cleanup.add(temp, () => removeFolder(temp));
cleanup.add(results, removeResults);
const databases = Array.from({ length: options.stacks }, (_, index) => {
  const name = `masara-e2e-${run}-${index + 1}`;
  const database = createDatabase({
    name,
    run,
    password: secrets.databasePassword,
    onStart: () => tellGuard({ container: name }),
    onCreated: () => tellGuard({ container: name, created: true }),
  });
  cleanup.add(`the container ${name}`, database.remove);
  return { number: index + 1, database };
});
cleanup.add('the processes', () => endTrees(processes));

try {
  // Until its starter has ended, the guard is still a descendant of this process.
  const [starterCode] = await guardStarted;
  if (starterCode !== 0) {
    throw new Error('The process that cleans up after a killed run did not start.');
  }
  // One turn for the whole run, whatever the number of its stacks. It ends with this process.
  const endTurn = await takeTurn({ say });
  cleanup.assertNotBegun();
  const startedAt = Date.now();
  await mkdir(join(temp, 'tmp'), { recursive: true, mode: 0o700 });
  if (options.stacks > 1) await assertTestsMatch();
  const stacks = await prepare();
  if (options.keep) {
    kept = true;
    // It may stay for hours, and does little while nobody uses it.
    await endTurn();
    await keepOpen(stacks[0]);
  }
  const codes = await Promise.all(stacks.map(runTests));
  const code = codes.find((each) => each !== 0) ?? 0;
  testsFailed = !cleanup.begun && code !== 0;
  if (!cleanup.begun) say(`The run took ${seconds(startedAt)}.`);
  await end(code);
} catch (error) {
  if (!cleanup.begun) complain(error.message);
  await end(1);
}
