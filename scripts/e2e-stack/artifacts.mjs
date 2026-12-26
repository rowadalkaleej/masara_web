// The files of the API build stay between runs, because a build from nothing takes minutes. A build that was cut short may
// leave a half-written file which looks up to date, so a marker is in the folder from the start of a build until it
// succeeded.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { removeFolder } from './folders.mjs';
import { tryLock } from './lock.mjs';

const MARKER = 'build-in-progress';
/** Holds the path of the API folder, for the name of the build folder has only its hash. */
const BUILT_FROM = 'built-from';

/** The name for the API in the folder `api`, a real and absolute path. */
export const artifactsName = (api) =>
  `masara-e2e-api-${createHash('sha256').update(api).digest('hex').slice(0, 12)}`;

export const artifactsFolder = (api) => join(tmpdir(), artifactsName(api));

/** Whether the last build in the folder failed or was cut short. */
export const isUnfinished = (folder) => existsSync(join(folder, MARKER));

/** Empties the folder after such a build. The marker and the path of the API stay, for this may be cut short too. */
export async function emptyArtifacts(folder) {
  // The system frees the lock of a killed run before the guard has ended its processes, which may still write here. The
  // guard removes the temp folder of that run after them.
  const temp = await readFile(join(folder, MARKER), 'utf8');
  for (let i = 0; i < 240 && temp && existsSync(temp); i++) await sleep(500);

  for (const entry of await readdir(folder)) {
    if (entry !== MARKER && entry !== BUILT_FROM) await removeFolder(join(folder, entry));
  }
}

/** Call it before the build of the API in the folder `api`. `temp` is the temp folder of the run that builds. */
export async function markBuild(folder, { api, temp }) {
  await mkdir(folder, { recursive: true, mode: 0o700 });
  await writeFile(join(folder, BUILT_FROM), api);
  await writeFile(join(folder, MARKER), temp);
}

/**
 * Call it only when the build succeeded: on Windows, one that was killed ends with the same exit code as one that failed.
 */
export const unmarkBuild = (folder) => rm(join(folder, MARKER));

/**
 * Removes the builds in `root` whose API folder is gone, as that of a worktree. A build that another run uses stays, and
 * so does one that does not say for which API it is. Answers with the API folders of the removed builds, and with the
 * builds that could not be removed.
 */
export async function removeOldBuilds(root = tmpdir()) {
  const removed = [];
  const failures = [];
  for (const name of await readdir(root)) {
    if (!/^masara-e2e-api-[0-9a-f]{12}$/.test(name)) continue;
    try {
      const api = await removeIfOld(join(root, name), name);
      if (api) removed.push(api);
    } catch (error) {
      failures.push({ name, error });
    }
  }
  return { removed, failures };
}

async function removeIfOld(folder, name) {
  const isOld = async () => {
    const api = await readIfThere(join(folder, BUILT_FROM));
    return api && artifactsName(api) === name && !existsSync(api) && api;
  };
  if (!(await isOld())) return undefined;
  const release = await tryLock(name);
  if (!release) return undefined;
  try {
    // Another run may have built or removed it in the meantime.
    const api = await isOld();
    if (!api) return undefined;
    // The processes of a killed run may still write here until the guard has removed its temp folder.
    const temp = await readIfThere(join(folder, MARKER));
    if (temp && existsSync(temp)) return undefined;
    // Cut short, this leaves a folder that no run takes for a finished build.
    await writeFile(join(folder, MARKER), '');
    await emptyArtifacts(folder);
    await removeFolder(folder);
    return api;
  } finally {
    await release();
  }
}

async function readIfThere(file) {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
}
