import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { acquireLock } from './lock.mjs';

const newName = () => `masara-lock-test-${randomBytes(4).toString('hex')}`;

test('a second holder says once that it waits, and gets the lock when the first releases it', async () => {
  const name = newName();
  const release = await acquireLock(name);
  let waits = 0;
  let held = false;
  const second = acquireLock(name, { onWait: () => waits++ }).then((releaseSecond) => {
    held = true;
    return releaseSecond;
  });

  await sleep(1200);
  assert.equal(held, false);
  assert.equal(waits, 1);

  await release();
  const releaseSecond = await second;
  await releaseSecond();
});

test('a free lock is held at once, without a word about waiting', async () => {
  const release = await acquireLock(newName(), { onWait: () => assert.fail('It waited.') });
  await release();
});

test('the lock is free after the process that held it was killed', async () => {
  const name = newName();
  const holder = spawn(
    process.execPath,
    [
      ...['--input-type=module', '--eval'],
      `const { acquireLock } = await import(process.argv[1]);
       await acquireLock(process.argv[2]);
       console.log('held');`,
      ...[new URL('./lock.mjs', import.meta.url).href, name],
    ],
    { stdio: ['ignore', 'pipe', 'inherit'] },
  );
  await once(holder.stdout, 'data');
  await assert.rejects(acquireLock(name, { patienceMs: 0 }));

  holder.kill('SIGKILL');
  await once(holder, 'exit');
  const release = await acquireLock(name, { patienceMs: 5000 });
  await release();
});

test('the wait ends with an error when the holder does not let go', async () => {
  const name = newName();
  const release = await acquireLock(name);
  await assert.rejects(acquireLock(name, { patienceMs: 600 }), /still holds the lock/);
  await release();
});
