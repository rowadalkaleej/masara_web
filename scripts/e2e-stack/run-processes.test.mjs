import assert from 'node:assert/strict';
import { test } from 'node:test';
import { processesOfRun } from './run-processes.mjs';

const RUN = 'a1b2c3d4';
const at = (pid, parent, startedAt, command = 'node') => ({ pid, parent, startedAt, command });
const pids = (processes) => processes.map(({ pid }) => pid);

const runner = at(10, 1, 100);

test('the runner and all its descendants belong to the run, and others do not', () => {
  const running = [at(1, 0, 50), at(12, 11, 120), at(11, 10, 110), runner, at(20, 1, 130)];
  assert.deepEqual(pids(processesOfRun(RUN, [runner], running)), [12, 11, 10]);
});

test('a process that names the run belongs to it, whoever started it', () => {
  const guard = at(30, 29, 105, `node guard.mjs ${RUN}`);
  assert.deepEqual(pids(processesOfRun(RUN, [], [guard, at(31, 29, 105, 'node guard.mjs')])), [30]);
});

test('a descendant is still known after its parents have ended', () => {
  const child = at(11, 10, 110);
  const grandchild = at(12, 11, 120);
  assert.deepEqual(pids(processesOfRun(RUN, [runner, child], [grandchild])), [12]);
});

test('a new process that got the id of one of the run does not belong to it', () => {
  const later = at(10, 1, 900);
  assert.deepEqual(processesOfRun(RUN, [runner], [later]), []);
});

test('a process that is older than the one with its parent id does not belong to the run', () => {
  assert.deepEqual(pids(processesOfRun(RUN, [runner], [runner, at(40, 10, 60)])), [10]);
});

test('a child of the process that got the id later does not belong to the run', () => {
  const running = [at(10, 1, 900), at(50, 10, 950)];
  assert.deepEqual(processesOfRun(RUN, [runner], running), []);
});
