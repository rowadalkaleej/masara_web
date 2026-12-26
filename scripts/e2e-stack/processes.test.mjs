import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, test } from 'node:test';
import { endTrees, start } from './processes.mjs';

const WINDOWS = process.platform === 'win32';
const HOUR = 3_600_000;
const STAY = 'setInterval(() => {}, 1000);';

const started = [];
after(() => started.filter(isRunning).forEach((pid) => process.kill(pid, 'SIGKILL')));

function isRunning(pid) {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
}

/** Starts a parent with one child. The parent stays, or ends at once and leaves the child. */
async function startFamily({ parentStays }) {
  // On Windows a child of Node ends with its parent, unless it is detached.
  const code = `
    const child = require('node:child_process').spawn(process.execPath, ['-e', '${STAY}'], {
      stdio: 'ignore', windowsHide: true, detached: ${WINDOWS},
    });
    child.unref();
    process.stdout.write(String(child.pid));
    ${parentStays ? STAY : ''}`;
  const startedFrom = Date.now();
  const parent = start(process.execPath, ['-e', code], { stdio: ['ignore', 'pipe', 'inherit'] });
  const root = { pid: parent.pid, startedFrom, startedTo: Date.now() };
  started.push(parent.pid);

  const ended = once(parent, 'exit');
  const child = Number(await once(parent.stdout, 'data'));
  started.push(child);
  if (!parentStays) await ended;
  return { root, child };
}

test('a parent and its child are ended, and an unrelated process is not', async () => {
  const unrelated = await startFamily({ parentStays: true });
  const { root, child } = await startFamily({ parentStays: true });

  await endTrees([root]);
  assert.equal(isRunning(root.pid), false);
  assert.equal(isRunning(child), false);
  assert.equal(isRunning(unrelated.root.pid), true);
  assert.equal(isRunning(unrelated.child), true);
});

test('a child is ended whose parent ended before', async () => {
  const { root, child } = await startFamily({ parentStays: false });
  assert.equal(isRunning(root.pid), false);
  assert.equal(isRunning(child), true);

  await endTrees([root]);
  assert.equal(isRunning(child), false);
});

test('a process that has the id of one of ours, but not its start time, is left alone', async () => {
  const { root, child } = await startFamily({ parentStays: true });
  const { pid, startedFrom, startedTo } = root;
  const ours = { pid, startedFrom: startedFrom - HOUR, startedTo: startedTo - HOUR };

  await endTrees([ours]);
  await endTrees([{ ...ours, endedAt: startedFrom - HOUR / 2 }]);
  assert.equal(isRunning(pid), true);
  assert.equal(isRunning(child), true);
});
