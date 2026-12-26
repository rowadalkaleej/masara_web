// Stands between the runner and the guard, and ends at once. The guard then has no living parent, so that a tool which ends
// the runner with all its descendants does not reach it. The runner's pipe comes in as file descriptor 3, for Node closes
// the standard input of a child that ended, and goes on as the guard's standard input.
import { join } from 'node:path';
import { start } from './processes.mjs';

start(process.execPath, [join(import.meta.dirname, 'guard.mjs')], {
  detached: true,
  stdio: [3, 'ignore', 'ignore'],
}).unref();
