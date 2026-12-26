import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'node:test';
import { createCleanup } from './cleanup.mjs';

test('everything registered is removed, one after the other, the newest first', async () => {
  const removed = [];
  const cleanup = createCleanup();
  cleanup.add('folder', () => removed.push('folder'));
  cleanup.add('database', async () => {
    await sleep(20);
    removed.push('database');
  });
  cleanup.add('processes', async () => {
    await sleep(40);
    removed.push('processes');
  });

  assert.deepEqual(await cleanup.run(), []);
  assert.deepEqual(removed, ['processes', 'database', 'folder']);
});

test('a step that fails is reported and does not stop the others', async () => {
  const removed = [];
  const cleanup = createCleanup();
  cleanup.add('folder', () => removed.push('folder'));
  cleanup.add('database', () => Promise.reject(new Error('Docker does not answer')));
  cleanup.add('web server', () => {
    throw new Error('not open');
  });
  cleanup.add('processes', () => removed.push('processes'));

  const failures = await cleanup.run();
  assert.deepEqual(removed, ['processes', 'folder']);
  assert.deepEqual(
    failures.map(({ name, error }) => `${name}: ${error.message}`),
    ['web server: not open', 'database: Docker does not answer'],
  );
});

test('asked twice, also while it is busy, it removes once and both wait for the end', async () => {
  let removed = 0;
  const cleanup = createCleanup();
  cleanup.add('database', async () => {
    await sleep(20);
    removed++;
  });

  const first = cleanup.run();
  await cleanup.run();
  assert.equal(removed, 1);
  await first;
  await cleanup.run();
  assert.equal(removed, 1);
});

test('once the cleanup began, nothing more can be registered, so nothing more is started', async () => {
  const cleanup = createCleanup();
  cleanup.add('database', () => sleep(20));
  const running = cleanup.run();
  assert.throws(() => cleanup.add('late', () => {}), /cleanup/);
  await running;
  assert.throws(() => cleanup.add('later', () => {}), /cleanup/);
});
