// Tells which processes belong to a run, for the test of the cleanup. It does not use `processes.mjs` for this: a mistake
// there must not hide what the cleanup left.
import { output } from './processes.mjs';

const WINDOWS = process.platform === 'win32';

/**
 * The processes in `running` that belong to the run: those already `known`, their descendants, and those that name the run
 * in their command line. An id counts only together with the start time, for the system gives it to a new process.
 */
export function processesOfRun(run, known, running) {
  const isSame = (one, other) => one.pid === other.pid && one.startedAt === other.startedAt;
  const isParent = (parent, child) => {
    if (parent.pid !== child.parent || parent.startedAt > child.startedAt) return false;
    const holder = running.find(({ pid }) => pid === parent.pid);
    return !holder || isSame(holder, parent) || holder.startedAt > child.startedAt;
  };

  const named = running.filter(({ command }) => command.includes(run));
  // A set goes on to what is added while it is read.
  const family = new Set([...known, ...named]);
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
  const list = await output('ps', ['-A', '-ww', '-o', 'pid=,ppid=,stat=,lstart=,args='], {
    env: { ...process.env, LC_ALL: 'C' },
  });
  // A process in state Z has ended and only waits for its parent. The time has five words: Sat Dec 26 10:00:00 2026.
  const line =
    /^\s*(?<pid>\d+)\s+(?<parent>\d+)\s+[^Z\s]\S*\s+(?<time>(?:\S+\s+){4}\S+)\s+(?<command>.*)$/;
  return parse(list, line, Date.parse);
}

function parse(list, pattern, readTime) {
  return list
    .split(/\r?\n/)
    .map((line) => pattern.exec(line)?.groups)
    .filter(Boolean)
    .map(({ pid, parent, time, command }) => ({
      pid: Number(pid),
      parent: Number(parent),
      startedAt: readTime(time),
      command,
    }));
}
