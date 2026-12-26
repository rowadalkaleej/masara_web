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

const MARKER = 'build-in-progress';

/** The name for the API in the folder `api`, a real and absolute path. */
export const artifactsName = (api) =>
  `masara-e2e-api-${createHash('sha256').update(api).digest('hex').slice(0, 12)}`;

export const artifactsFolder = (api) => join(tmpdir(), artifactsName(api));

/** Whether the last build in the folder failed or was cut short. */
export const isUnfinished = (folder) => existsSync(join(folder, MARKER));

/** Empties the folder after such a build. The marker stays, for this may be cut short too. */
export async function emptyArtifacts(folder) {
  // The system frees the lock of a killed run before the guard has ended its processes, which may still write here. The
  // guard removes the temp folder of that run after them.
  const temp = await readFile(join(folder, MARKER), 'utf8');
  for (let i = 0; i < 240 && temp && existsSync(temp); i++) await sleep(500);

  for (const entry of await readdir(folder)) {
    if (entry !== MARKER) await removeFolder(join(folder, entry));
  }
}

/** Call it before the build. `temp` is the temp folder of the run that builds. */
export async function markBuild(folder, temp) {
  await mkdir(folder, { recursive: true, mode: 0o700 });
  await writeFile(join(folder, MARKER), temp);
}

/**
 * Call it only when the build succeeded: on Windows, one that was killed ends with the same exit code as one that failed.
 */
export const unmarkBuild = (folder) => rm(join(folder, MARKER));
