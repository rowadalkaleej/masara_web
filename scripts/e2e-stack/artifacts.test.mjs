import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  artifactsName,
  emptyArtifacts,
  isUnfinished,
  markBuild,
  removeOldBuilds,
  unmarkBuild,
} from './artifacts.mjs';
import { acquireLock } from './lock.mjs';

let root;
let goneApi;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'masara-artifacts-test-'));
  goneApi = join(root, 'masara_api-gone');
});
afterEach(() => rm(root, { recursive: true, force: true }));

/** Makes the folder that a run with the API in `api` leaves. `temp` is the temp folder of a run that did not finish. */
async function build(api, { temp } = {}) {
  const folder = join(root, artifactsName(api));
  await markBuild(folder, { api, temp: temp ?? join(root, 'run') });
  await mkdir(join(folder, 'obj'));
  await writeFile(join(folder, 'obj', 'Api.dll'), 'code');
  if (!temp) await unmarkBuild(folder);
  return folder;
}

test('the build of an API folder that is gone is removed', async () => {
  const folder = await build(goneApi);
  assert.deepEqual(await removeOldBuilds(root), { removed: [goneApi], failures: [] });
  assert.equal(existsSync(folder), false);
});

test('the build of an API folder that exists stays as it is', async () => {
  const api = join(root, 'masara_api');
  await mkdir(api);
  const folder = await build(api);
  assert.deepEqual(await removeOldBuilds(root), { removed: [], failures: [] });
  assert.ok(existsSync(join(folder, 'obj', 'Api.dll')));
  assert.equal(isUnfinished(folder), false);
});

test('a build that another run uses stays, and goes once that run let go of it', async () => {
  const folder = await build(goneApi);
  const release = await acquireLock(artifactsName(goneApi));
  try {
    assert.deepEqual(await removeOldBuilds(root), { removed: [], failures: [] });
    assert.ok(existsSync(join(folder, 'obj', 'Api.dll')));
  } finally {
    await release();
  }
  assert.deepEqual((await removeOldBuilds(root)).removed, [goneApi]);
});

test('a build that was cut short stays while the temp folder of its run exists, and goes after that', async () => {
  const temp = join(root, 'cut-short');
  await mkdir(temp);
  const folder = await build(goneApi, { temp });
  assert.deepEqual(await removeOldBuilds(root), { removed: [], failures: [] });
  assert.ok(existsSync(join(folder, 'obj', 'Api.dll')));

  await rm(temp, { recursive: true });
  assert.deepEqual((await removeOldBuilds(root)).removed, [goneApi]);
  assert.equal(existsSync(folder), false);
});

test('a folder that does not name its API, or names one that it is not for, stays', async () => {
  const unnamed = join(root, 'masara-e2e-api-0123456789ab');
  await mkdir(unnamed);
  await writeFile(join(unnamed, 'Api.dll'), 'code');
  const other = join(root, 'masara-e2e-api-ba9876543210');
  await markBuild(other, { api: goneApi, temp: '' });

  assert.deepEqual(await removeOldBuilds(root), { removed: [], failures: [] });
  assert.ok(existsSync(join(unnamed, 'Api.dll')));
  assert.ok(existsSync(other));
});

test('an emptied folder still says that it is unfinished and which API it is for', async () => {
  const folder = await build(goneApi, { temp: join(root, 'gone-run') });
  const before = (await readdir(folder)).filter((name) => name !== 'obj');
  await emptyArtifacts(folder);
  assert.deepEqual(await readdir(folder), before);
  assert.equal(isUnfinished(folder), true);
  assert.deepEqual((await removeOldBuilds(root)).removed, [goneApi]);
});

test('a temp folder that cannot be listed is no failure', async () => {
  assert.deepEqual(await removeOldBuilds(join(root, 'none')), { removed: [], failures: [] });
});

// Only Windows keeps a folder in which a process works.
test(
  'a build that is still held fails at once, and goes with a later run',
  { skip: process.platform !== 'win32' },
  async () => {
    const folder = await build(goneApi);
    const deep = join(folder, 'obj', 'Api', 'net');
    await mkdir(deep, { recursive: true });
    const holder = spawn(process.execPath, ['-e', 'console.log(); setInterval(() => {}, 1000)'], {
      cwd: deep,
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    const ended = once(holder, 'exit');
    try {
      await once(holder.stdout, 'data');
      const { removed, failures } = await Promise.race([
        removeOldBuilds(root),
        sleep(5000, { removed: 'too slow', failures: [] }, { ref: false }),
      ]);
      assert.deepEqual(removed, []);
      assert.deepEqual(
        failures.map(({ name }) => name),
        [artifactsName(goneApi)],
      );
      assert.equal(isUnfinished(folder), true);
    } finally {
      holder.kill();
      await ended;
    }
    assert.deepEqual((await removeOldBuilds(root)).removed, [goneApi]);
  },
);
