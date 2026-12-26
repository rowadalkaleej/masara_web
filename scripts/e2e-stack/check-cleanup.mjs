// Runs the real `run.mjs` against real Docker, ends it in every way that matters, and checks that nothing of it is left.
// It takes minutes and needs masara_api, so it is not one of the `*.test.mjs` that CI runs.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { setInterval } from 'node:timers';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { IMAGE, removeContainer } from './database.mjs';
import { removeFolder } from './folders.mjs';
import { takeTurn } from './lock.mjs';
import { COMMAND_LIMIT_MS, endTrees, output, start } from './processes.mjs';
import { isSame, listProcesses, processesOfRun } from './run-processes.mjs';

const WINDOWS = process.platform === 'win32';
/** Holds the id of the process that started this one through `runWithCtrlC`. */
const STARTED_BY = 'MASARA_CHECK_CLEANUP_STARTED_BY';
const ROOT = resolve(import.meta.dirname, '../..');
/** An API build from nothing takes minutes on a busy computer. */
const START_LIMIT_MS = 15 * 60_000;

const { api } = parseArgs({
  options: { api: { type: 'string', default: '../masara_api' } },
}).values;

/** A container that is not of any run. It ends by itself if this test is killed. */
const bystander = `masara-bystander-${randomBytes(4).toString('hex')}`;
let runner;
let interrupted = false;

if (WINDOWS && !process.env[STARTED_BY]) process.exit(await runWithCtrlC());
if (!(await canPressCtrlC())) {
  console.error('Ctrl+C does not reach a program that this test starts, so it cannot test it.');
  process.exit(1);
}

before(() =>
  output('docker', ['run', '--detach', '--rm', '--name', bystander, IMAGE, 'sleep', '2h']),
);
after(() => removeContainer(bystander));

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(signal, interrupt);
if (process.env[STARTED_BY]) {
  // Killed, that one cannot pass it on.
  setInterval(() => {
    try {
      process.kill(Number(process.env[STARTED_BY]), 0);
    } catch {
      interrupt();
    }
  }, 1000).unref();
}

async function interrupt() {
  if (interrupted) return;
  interrupted = true;
  // The guard of the run removes the rest.
  runner?.kill('SIGKILL');
  await removeContainer(bystander).catch(() => {});
  process.exit(1);
}

// One turn for all runs. Each of them is part of it, and does not wait within the time it has to start.
const endTurn = await takeTurn({ say: console.log });
after(endTurn);

const ONE_TEST = ['e2e/home.spec.ts', '--', '--grep', 'Ahmed lands on the dashboard'];

check('the tests pass', { args: ONE_TEST, exitCode: 0 });
// No test ends within a millisecond.
check('a test fails', {
  args: [...ONE_TEST, '--timeout=1'],
  exitCode: 1,
  prints: '1 failed',
  keepsTrace: true,
});
check('Ctrl+C on a kept stack', { args: ['--keep'], when: isKept, end: pressCtrlC, exitCode: 0 });
check('the command is killed on a kept stack', { args: ['--keep'], when: isKept, end: kill });
check('the process tree is killed on a kept stack', {
  args: ['--keep'],
  when: isKept,
  end: killTree,
});
// Last, for the next run after a build that was cut short builds the API from nothing.
check('Ctrl+C during the build', {
  args: ['--keep'],
  when: isBuilding,
  end: pressCtrlC,
  exitCode: 130,
});
check('the process tree is killed during the build', {
  args: ['--keep'],
  when: isBuilding,
  end: killTree,
});

/** Starts a run, ends it with `end` once `when` holds, or lets it end by itself, and checks what is left. */
function check(name, { args, when, end, exitCode, prints, keepsTrace }) {
  test(name, async () => {
    const run = startRun(args);
    try {
      if (when) {
        await until(START_LIMIT_MS, `the run is ready for "${name}"`, async () => {
          run.assertRunning();
          return when(run);
        });
        await run.look();
        run.assertRunning();
        assert.ok(existsSync(run.temp), `The run has no folder ${run.temp}.`);
        await end(run);
      } else {
        await until(START_LIMIT_MS, 'the run ends', async () => {
          if (run.id) await run.look();
          await sleep(1500);
          return run.hasEnded();
        });
      }
      assert.deepEqual(await problemsOf(run, { exitCode, prints, keepsTrace }), []);
    } catch (error) {
      console.error(
        `The last output of the run:\n${run.printed.split('\n').slice(-20).join('\n')}`,
      );
      throw error;
    } finally {
      await removeRun(run);
    }
  });
}

function startRun(args) {
  assert.ok(!interrupted, 'The test was interrupted.');
  const script = join(import.meta.dirname, 'run.mjs');
  const child = start(process.execPath, [script, '--api', api, ...args], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  runner = child;
  const run = {
    child,
    printed: '',
    known: [],
    get id() {
      return /^Run (\w+)/m.exec(run.printed)?.[1];
    },
    get temp() {
      return join(tmpdir(), `masara-e2e-${run.id}`);
    },
    get results() {
      return join(ROOT, 'test-results', run.id);
    },
    hasEnded: () => child.exitCode !== null || child.signalCode !== null,
    assertRunning() {
      assert.ok(!run.hasEnded(), 'The command ended before it was meant to.');
    },
    /** Remembers the processes of the run, for they cannot be told from others once their parents have ended. */
    async look() {
      const running = await listProcesses();
      const listedAt = Date.now();
      const root = running.filter(({ pid }) => pid === child.pid && !run.hasEnded());
      const ours = processesOfRun(run.id, [...run.known, ...root], running);
      for (const one of run.known) {
        if (!ours.some((other) => isSame(one, other))) one.endedBy ??= listedAt;
      }
      run.known.push(...ours.filter((one) => !run.known.some((other) => isSame(one, other))));
      return ours;
    },
  };
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8').on('data', (chunk) => (run.printed += chunk));
  }
  return run;
}

/** Answers with what is wrong once the run was ended: how it ended, and what it left. */
async function problemsOf(run, { exitCode, prints, keepsTrace }) {
  const deadline = Date.now() + COMMAND_LIMIT_MS;
  let left;
  do {
    await sleep(500);
    left = await leftOf(run, { keepsTrace });
  } while ((left.length || !run.hasEnded()) && Date.now() < deadline);

  const problems = left.map((one) => `left behind: ${one}`);
  if (!run.hasEnded()) problems.push('the command still runs');
  else if (exitCode !== undefined && run.child.exitCode !== exitCode) {
    problems.push(`the exit code is ${run.child.exitCode} and not ${exitCode}`);
  }
  if (prints && !run.printed.includes(prints)) problems.push(`it did not print "${prints}"`);
  if (!(await isRunning(bystander))) problems.push('a container that is not of the run is gone');
  return problems;
}

function isKept({ printed }) {
  return printed.includes('Ctrl+C ends the stack');
}

/** The run may still wait for another one that builds, or empty the folder of the build. */
async function isBuilding(run) {
  if (!run.id || !(await containersOf(run)).length) return false;
  assert.ok(!run.printed.includes('Built the API'), 'The API was built before the run was ended.');
  return (await run.look()).some(({ command }) => /dotnet.* publish /.test(command));
}

function kill({ child }) {
  child.kill('SIGKILL');
}

async function killTree(run) {
  if (WINDOWS) {
    // It fails when a process of the tree ended by itself in the meantime.
    await output('taskkill', ['/T', '/F', '/PID', String(run.child.pid)]).catch(() => {});
    return;
  }
  const family = new Set([run.child.pid]);
  for (const pid of family) {
    for (const one of run.known) if (one.parent === pid) family.add(one.pid);
  }
  for (const pid of family) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // It ended by itself.
    }
  }
}

/** The run has a console of its own on Windows, and only a process on that console can press Ctrl+C there. */
async function pressCtrlC({ child }) {
  if (!WINDOWS) return child.kill('SIGINT');
  const script = `
    Add-Type -Namespace Win32 -Name Console -MemberDefinition @'
      [DllImport("kernel32.dll")] public static extern bool FreeConsole();
      [DllImport("kernel32.dll")] public static extern bool AttachConsole(uint pid);
      [DllImport("kernel32.dll")] public static extern bool SetConsoleCtrlHandler(IntPtr handler, bool add);
      [DllImport("kernel32.dll")] public static extern bool GenerateConsoleCtrlEvent(uint type, uint group);
'@
    [void][Win32.Console]::FreeConsole()
    if (-not [Win32.Console]::AttachConsole(${child.pid})) { exit 3 }
    [void][Win32.Console]::SetConsoleCtrlHandler([IntPtr]::Zero, $true)
    if (-not [Win32.Console]::GenerateConsoleCtrlEvent(0, 0)) { exit 4 }
    Start-Sleep -Milliseconds 500`;
  await output('powershell.exe', encoded(script));
}

/**
 * `npm run` and Git Bash switch Ctrl+C off for what they start, and a program passes that on to all it starts. Only a
 * program itself can switch it on again, which Node cannot. So PowerShell does, and starts this test once more.
 */
async function runWithCtrlC() {
  const script = `
    $ProgressPreference = 'SilentlyContinue'
    Add-Type -Namespace Win32 -Name Console -MemberDefinition @'
      [DllImport("kernel32.dll")] public static extern bool SetConsoleCtrlHandler(IntPtr handler, bool add);
'@
    [void][Win32.Console]::SetConsoleCtrlHandler([IntPtr]::Zero, $false)
    $parts = ConvertFrom-Json $env:MASARA_CHECK_CLEANUP_COMMAND
    & $parts[0] $parts[1..($parts.Length - 1)]
    exit $LASTEXITCODE`;
  const command = [process.execPath, ...process.execArgv, ...process.argv.slice(1)];
  const child = start('powershell.exe', encoded(script), {
    stdio: 'inherit',
    // On the console of this one, so that Ctrl+C of the user reaches the test.
    windowsHide: false,
    env: {
      ...process.env,
      [STARTED_BY]: String(process.pid),
      MASARA_CHECK_CLEANUP_COMMAND: JSON.stringify(command),
    },
  });
  // The test hears it too, and cleans up.
  process.on('SIGINT', () => {});
  const [code] = await once(child, 'exit');
  return code ?? 1;
}

function encoded(script) {
  const text = Buffer.from(script, 'utf16le').toString('base64');
  return ['-NoProfile', '-NonInteractive', '-EncodedCommand', text];
}

/** Tries it on a small program, for without it the runs would wait for minutes. */
async function canPressCtrlC() {
  const child = start(
    process.execPath,
    [
      '-e',
      "process.on('SIGINT', () => process.exit(0)); console.log(); setInterval(() => {}, 1000);",
    ],
    { stdio: ['ignore', 'pipe', 'ignore'] },
  );
  const end = once(child, 'exit');
  await once(child.stdout, 'data');
  await pressCtrlC({ child });
  const ended = await Promise.race([end, sleep(5000, false)]);
  child.kill('SIGKILL');
  return Boolean(ended);
}

async function containersOf({ id }) {
  const filter = `label=masara.e2e.run=${id}`;
  const list = await output('docker', [
    'ps',
    '--all',
    '--filter',
    filter,
    '--format',
    '{{.Names}}',
  ]);
  return list.split(/\s+/).filter(Boolean);
}

const isRunning = async (container) =>
  (await output('docker', ['ps', '--quiet', '--filter', `name=^${container}$`])).trim() !== '';

async function leftOf(run, { keepsTrace }) {
  const folders = keepsTrace ? [run.temp] : [run.temp, run.results];
  return [
    ...(await run.look()).map(({ pid, command }) => `process ${pid}: ${command.slice(0, 200)}`),
    ...(await containersOf(run)).map((name) => `container ${name}`),
    ...folders.filter(existsSync).map((folder) => `folder ${folder}`),
  ];
}

/** Removes what the run left, and the trace of the test that failed. After a good cleanup there is nothing else. */
async function removeRun(run) {
  if (!run.id) return kill(run);
  const left = await run.look();
  await endTrees(
    left.map((one) => ({ ...one, startedFrom: one.startedAt, startedTo: one.startedAt })),
  );
  for (const name of await containersOf(run)) await removeContainer(name);
  for (const folder of [run.temp, run.results]) await removeFolder(folder);
}

async function until(limit, what, holds) {
  const deadline = Date.now() + limit;
  while (!(await holds())) {
    if (Date.now() > deadline) throw new Error(`Waited ${limit / 60_000} minutes until ${what}.`);
    await sleep(500);
  }
}
