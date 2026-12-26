// Removes what a run started when the runner was killed and could not do it. The runner writes to the pipe what to remove,
// one JSON object on a line, before it starts it; a process follows as soon as it has an id. When the runner ends, however
// it ends, the pipe closes.
import { createInterface } from 'node:readline';
import { removeContainer } from './database.mjs';
import { holdsTrace, removeFolder } from './folders.mjs';
import { COMMAND_LIMIT_MS, endTrees } from './processes.mjs';

const folders = new Set();
const testResults = new Set();
const containers = new Map();
const processes = new Map();
let goodbye = false;

function note(line) {
  const { folder, results, container, created, process, done } = JSON.parse(line);
  if (folder) folders.add(folder);
  if (results) testResults.add(results);
  // Told again, a container now exists, and a process has ended.
  if (container) containers.set(container, created);
  if (process) processes.set(`${process.pid} ${process.startedFrom}`, process);
  if (done) goodbye = true;
}

/** Nobody is left to report to, and one failure must not stop the rest. */
async function attempt(remove) {
  try {
    await remove();
  } catch {
    // The next step still runs.
  }
}

await attempt(async () => {
  for await (const line of createInterface({ input: process.stdin })) {
    await attempt(() => note(line));
  }
});

if (!goodbye) {
  await attempt(() => endTrees([...processes.values()]));
  for (const [name, created] of containers) {
    if (created) await attempt(() => removeContainer(name));
  }
  for (const folder of folders) await attempt(() => removeFolder(folder));
  for (const results of testResults) {
    await attempt(async () => {
      if (!(await holdsTrace(results))) await removeFolder(results);
    });
  }
  // Last, for it can take as long as the `docker run` that was cut off, and the next run waits for the temp folder.
  for (const [name, created] of containers) {
    if (!created) await attempt(() => removeContainer(name, COMMAND_LIMIT_MS));
  }
}
