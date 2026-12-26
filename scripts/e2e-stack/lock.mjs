import { statSync, unlinkSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const WINDOWS = process.platform === 'win32';

/**
 * Waits until no other process holds the lock `name`, and answers with a function that releases it. The holder listens on
 * a named pipe or a socket, which the system closes when the holder ends, however it ends.
 */
export async function acquireLock(name, { patienceMs = 15 * 60_000, onWait = () => {} } = {}) {
  const deadline = Date.now() + patienceMs;
  let waiting = false;
  for (;;) {
    const release = await tryLock(name);
    if (release) return release;
    if (Date.now() >= deadline) {
      const minutes = patienceMs / 60_000;
      throw new Error(
        `Another run still holds the lock ${name} after ${minutes} minutes. End it first.`,
      );
    }
    if (!waiting) onWait();
    waiting = true;
    await sleep(500);
  }
}

/** Takes the lock only if it is free now, and otherwise answers with nothing. */
export async function tryLock(name) {
  const path = WINDOWS ? `\\\\.\\pipe\\${name}` : join(tmpdir(), `${name}.sock`);
  for (;;) {
    const release = await listen(path);
    if (release || WINDOWS || !(await removeStale(path))) return release;
  }
}

/** Answers with nothing when another process listens there, or left its socket. */
function listen(path) {
  const server = createServer((socket) => socket.destroy());
  return new Promise((resolve, reject) => {
    server.on('error', (error) => (error.code === 'EADDRINUSE' ? resolve() : reject(error)));
    server.listen(path, () => resolve(() => new Promise((closed) => server.close(closed))));
  });
}

/** The file of a Unix socket outlives a holder that was killed. Then nobody accepts a connection. */
async function removeStale(path) {
  const before = identity(path);
  const refused = await new Promise((resolve) => {
    const socket = connect(path, () => {
      socket.destroy();
      resolve(false);
    });
    socket.on('error', (error) => resolve(error.code === 'ECONNREFUSED'));
  });
  // Another waiting process may have replaced the file by its own socket in the meantime.
  if (!refused || before === undefined || identity(path) !== before) return false;
  unlinkSync(path);
  return true;
}

function identity(path) {
  const file = statSync(path, { bigint: true, throwIfNoEntry: false });
  return file && `${file.ino} ${file.ctimeNs}`;
}
