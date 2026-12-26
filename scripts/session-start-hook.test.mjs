import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';

// masara_api has the same hook. What the script in masara_docs does is tested there.
const HOOKS = join(import.meta.dirname, '../.claude/hooks');

let sandbox;
const at = (...names) => join(sandbox, ...names);
const git = (...args) => execFileSync('git', ['-C', at('masara_web'), ...args], { stdio: 'pipe' });
const startIn = (...folder) =>
  execFileSync(process.execPath, [at(...folder, '.claude/hooks/session-start.mjs')], {
    encoding: 'utf8',
    cwd: at(...folder),
  });

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), 'session-start-hook-'));
  cpSync(HOOKS, at('masara_web/.claude/hooks'), { recursive: true });
  git('init', '-q', '-b', 'main');
  git('add', '.');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '-qm', 'First');
  mkdirSync(at('masara_docs/scripts'), { recursive: true });
  writeFileSync(at('masara_docs/scripts/session-start.mjs'), "console.log('the script ran');\n");
});
afterEach(() => rmSync(sandbox, { recursive: true, force: true, maxRetries: 10 }));

test('runs the script of the docs, also from a worktree in any place', () => {
  git('worktree', 'add', '-q', at('masara_web-7'));
  git('worktree', 'add', '-q', at('masara_web/.claude/worktrees/seven'));
  for (const folder of ['masara_web', 'masara_web-7', 'masara_web/.claude/worktrees/seven']) {
    assert.equal(startIn(folder), 'the script ran\n');
  }
});

test('says so when the docs are too old to have the script', () => {
  rmSync(at('masara_docs/scripts'), { recursive: true });
  assert.match(startIn('masara_web'), /masara_docs is too old/);
});

test('says nothing in a clone without the docs', () => {
  rmSync(at('masara_docs'), { recursive: true });
  assert.equal(startIn('masara_web'), '');
});
