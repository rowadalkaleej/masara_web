import { setTimeout as sleep } from 'node:timers/promises';
import { output } from './processes.mjs';

export const IMAGE = 'postgres:17-alpine';

const docker = (args, options) => output('docker', args, options);

/** Whether the image is on this computer. Fails when Docker does not answer. */
export async function hasImage() {
  try {
    await docker(['image', 'inspect', '--format', '{{.Id}}', IMAGE]);
    return true;
  } catch (error) {
    if (/no such image/i.test(error.message)) return false;
    throw new Error(`Docker does not answer. Is it running? ${error.message}`, { cause: error });
  }
}

/** A PostgreSQL container that keeps its data in memory. */
export function createDatabase({ name, run, password, onStart, onCreated }) {
  let creation;

  return {
    /** Answers with the connection string, once the server accepts connections. */
    async start() {
      onStart();
      creation = docker(
        [
          ...['run', '--detach', '--name', name, '--label', `masara.e2e.run=${run}`],
          ...['--env', 'POSTGRES_PASSWORD', '--env', 'POSTGRES_DB=masara'],
          ...['--publish', '127.0.0.1::5432', '--tmpfs', '/var/lib/postgresql/data'],
          IMAGE,
        ],
        { env: { ...process.env, POSTGRES_PASSWORD: password } },
      );
      await creation;
      onCreated();
      await waitUntilReady(name);
      const port = (await docker(['port', name, '5432/tcp'])).trim().split(':').at(-1);
      return `Host=127.0.0.1;Port=${port};Database=masara;Username=postgres;Password=${password}`;
    },

    /** Lets a `docker run` that is under way end first: Docker would still make the container after the removal. */
    async remove() {
      if (!creation) return;
      await creation.catch(() => {});
      await removeContainer(name);
    },
  };
}

/** The image starts the server twice. The first one, for its setup, does not listen on TCP. */
async function waitUntilReady(name) {
  const deadline = Date.now() + 120_000;
  for (;;) {
    try {
      await docker(['exec', name, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres']);
      return;
    } catch (error) {
      if (/is not running|no such container/i.test(error.message)) {
        throw new Error(`The database ended while it started: ${error.message}`, { cause: error });
      }
      if (Date.now() > deadline) {
        throw new Error(`The database is not ready after 2 minutes: ${error.message}`, {
          cause: error,
        });
      }
      await sleep(300);
    }
  }
}

/** Removes the container, and tries for `patienceMs` when there is none yet: Docker may still be making it. */
export async function removeContainer(name, patienceMs = 0) {
  const deadline = Date.now() + patienceMs;
  for (;;) {
    let failure;
    try {
      // For a container that does not exist, `rm --force` succeeds in some versions, but does not print its name.
      if ((await docker(['rm', '--force', '--volumes', name])).trim() === name) return;
    } catch (error) {
      if (!/no such container/i.test(error.message)) failure = error;
    }
    if (Date.now() >= deadline) {
      if (failure) throw failure;
      return;
    }
    await sleep(500);
  }
}
