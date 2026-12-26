import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const WINDOWS = process.platform === 'win32';

/** `ps` knows the second in which a process started, Windows much more. */
const CLOCK_SLACK_MS = WINDOWS ? 100 : 2000;

/** No short command takes longer, also `docker run` on a busy computer. */
export const COMMAND_LIMIT_MS = 120_000;

/**
 * Starts a process with a console (Windows) or session of its own. Ctrl+C then reaches the runner alone, which ends the
 * others in order, and a second one does not reach a `docker rm`.
 */
export function start(command, args, options) {
  return spawn(command, args, { windowsHide: true, detached: !WINDOWS, ...options });
}

/** Runs a short command and answers with what it printed. */
export function output(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = start(command, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: COMMAND_LIMIT_MS,
      ...options,
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (err += chunk));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(out);
      else reject(new Error(err.trim() || out.trim() || `${command} ended with ${code}`));
    });
  });
}

/**
 * Ends the given processes and all their descendants, and waits until they are gone. A root is
 * `{ pid, startedFrom, startedTo, endedAt? }`, times in milliseconds: it may have ended, and left descendants.
 */
export async function endTrees(roots) {
  if (!roots.length) return;
  const known = [...roots];
  let found;
  // Attempts are counted and not time: on a busy computer the list alone can take half a minute.
  for (let attempt = 0; attempt < 10; attempt++) {
    found = findTrees(known, await listProcesses());
    if (!found.length) return;
    for (const { pid } of found) signal(pid, 'SIGKILL');
    for (let i = 0; i < 50 && found.some(({ pid }) => signal(pid, 0)); i++) await sleep(100);
    // One may have started another while the list was read, so look again, also for children of those just ended.
    known.push(...found);
  }
  throw new Error(`Still running: ${found.map(({ pid }) => pid).join(', ')}`);
}

function signal(pid, name) {
  try {
    return process.kill(pid, name);
  } catch {
    return false;
  }
}

/**
 * The id of a process that ended is soon given to a new one, so an id counts only together with the time: a process is
 * ours when it started when ours did, and a child is ours when its parent's id was still ours at its start. Outside
 * Windows a child whose parent ended gets another one, but stays in the group that `start` made for its root. A group's id
 * is not given to a new process while the group has members.
 */
function findTrees(known, running) {
  const found = new Map();
  const visit = ({ pid, startedFrom, startedTo, endedAt }) => {
    if (found.has(pid)) return;
    const holder = running.find((process) => process.pid === pid);
    const isOurs =
      holder !== undefined &&
      endedAt === undefined &&
      holder.startedAt >= startedFrom - CLOCK_SLACK_MS &&
      holder.startedAt <= startedTo + CLOCK_SLACK_MS;
    if (isOurs) found.set(pid, { pid, startedFrom, startedTo });

    const oursUntil = isOurs ? Infinity : (endedAt ?? holder?.startedAt ?? Infinity);
    for (const { pid: child, parent, group, startedAt } of running) {
      if (startedAt < startedFrom - CLOCK_SLACK_MS) continue;
      const isChild = parent === pid && startedAt < oursUntil;
      const isInGroup = group === pid && (isOurs || !holder);
      if (isChild || isInGroup) {
        visit({ pid: child, startedFrom: startedAt, startedTo: startedAt });
      }
    }
  };
  known.forEach(visit);
  return [...found.values()];
}

async function listProcesses() {
  if (WINDOWS) {
    const lines = await output('powershell.exe', [
      ...['-NoProfile', '-NonInteractive', '-Command'],
      `Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, CreationDate |
        Where-Object CreationDate |
        ForEach-Object {
          "$($_.ProcessId) $($_.ParentProcessId) $(([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds())"
        }`,
    ]);
    return parse(lines, /^(?<pid>\d+) (?<parent>\d+) (?<time>\d+)$/, Number);
  }
  const lines = await output('ps', ['-A', '-o', 'pid=,ppid=,pgid=,stat=,lstart='], {
    env: { ...process.env, LC_ALL: 'C' },
  });
  // A process in state Z has ended and only waits for its parent to ask for the exit code.
  const line = /^\s*(?<pid>\d+)\s+(?<parent>\d+)\s+(?<group>\d+)\s+[^Z\s]\S*\s+(?<time>.+?)\s*$/;
  return parse(lines, line, Date.parse);
}

function parse(lines, pattern, readTime) {
  return lines
    .split(/\r?\n/)
    .map((line) => pattern.exec(line)?.groups)
    .filter(Boolean)
    .map(({ pid, parent, group, time }) => ({
      pid: Number(pid),
      parent: Number(parent),
      group: Number(group),
      startedAt: readTime(time),
    }));
}
