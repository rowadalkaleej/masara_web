// Tells which processes belong to a run, for the test of the cleanup. It does not use how `processes.mjs` finds the
// processes of a run: a mistake there must not hide what the cleanup left.
import { output } from './processes.mjs';

const WINDOWS = process.platform === 'win32';

/** Outside Windows, `ps` may tell a start time that is a second off from the one before. */
const CLOCK_SLACK_MS = WINDOWS ? 0 : 2000;

/** An id counts only together with the start time, for the system gives it to a new process. */
export const isSame = (one, other) =>
  one.pid === other.pid && Math.abs(one.startedAt - other.startedAt) <= CLOCK_SLACK_MS;

/**
 * The processes in `running` that belong to the run: those already `known`, their descendants, and the guard, which names
 * the run in its command line. A known process has `endedBy` once it was seen to have ended: what starts later under its
 * id belongs to somebody else.
 */
export function processesOfRun(run, known, running) {
  const isParent = (parent, child) => {
    if (child.parent !== parent.pid && child.group !== parent.pid) return false;
    if (child.startedAt < parent.startedAt || child.startedAt > (parent.endedBy ?? Infinity)) {
      return false;
    }
    const holder = running.find(({ pid }) => pid === parent.pid);
    return !holder || isSame(holder, parent) || holder.startedAt > child.startedAt;
  };

  const guards = running.filter(({ command }) => new RegExp(`guard\\.mjs"? ${run}`).test(command));
  // A set goes on to what is added while it is read.
  const family = new Set([...known, ...guards]);
  for (const parent of family) {
    for (const one of running) if (isParent(parent, one)) family.add(one);
  }
  return running.filter((one) => [...family].some((other) => isSame(one, other)));
}

export async function listProcesses() {
  if (WINDOWS) {
    const list = await output('powershell.exe', [
      ...['-NoProfile', '-NonInteractive', '-Command'],
      `[Console]::OutputEncoding = [Text.Encoding]::UTF8
        Get-CimInstance Win32_Process | Where-Object CreationDate | ForEach-Object {
          $started = ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds()
          "$($_.ProcessId) $($_.ParentProcessId) $started $($_.Name) $($_.CommandLine -replace '\\s+', ' ')"
        }`,
    ]);
    return parse(list, /^(?<pid>\d+) (?<parent>\d+) (?<time>\d+) (?<command>.*)$/, Number);
  }
  const list = await output('ps', ['-A', '-ww', '-o', 'pid=,ppid=,pgid=,stat=,lstart=,args='], {
    env: { ...process.env, LC_ALL: 'C' },
  });
  // A process in state Z has ended and only waits for its parent. The time has five words: Sat Dec 26 10:00:00 2026.
  const line =
    /^\s*(?<pid>\d+)\s+(?<parent>\d+)\s+(?<group>\d+)\s+[^Z\s]\S*\s+(?<time>(?:\S+\s+){4}\S+)\s+(?<command>.*)$/;
  return parse(list, line, Date.parse);
}

function parse(list, pattern, readTime) {
  return list
    .split(/\r?\n/)
    .map((line) => pattern.exec(line)?.groups)
    .filter(Boolean)
    .map(({ pid, parent, group, time, command }) => ({
      pid: Number(pid),
      parent: Number(parent),
      // Windows has no groups.
      group: group && Number(group),
      startedAt: readTime(time),
      command,
    }));
}
