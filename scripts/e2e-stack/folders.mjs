import { existsSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';

/** Tries again for a while: Windows keeps the files of a process a moment longer than the process. */
export const removeFolder = (folder) =>
  rm(folder, { recursive: true, force: true, maxRetries: 20 });

/** Whether Playwright wrote the trace of a failed test into its results, which a run that was cut short may have. */
export const holdsTrace = async (results) =>
  existsSync(results) &&
  (await readdir(results, { recursive: true })).some((file) => file.endsWith('trace.zip'));
