import assert from 'node:assert/strict';
import { test } from 'node:test';
import { UsageError, readArguments } from './args.mjs';

const refused = (args, message) =>
  assert.throws(
    () => readArguments(args),
    (error) => error instanceof UsageError && message.test(error.message),
  );

test('without arguments: one stack, the API beside this repository, every test', () => {
  assert.deepEqual(readArguments([]), {
    api: '../masara_api',
    stacks: 1,
    settings: [],
    keep: false,
    playwright: [],
  });
});

test('--api and --stacks take a value', () => {
  const options = readArguments(['--api', '../other', '--stacks', '3']);
  assert.equal(options.api, '../other');
  assert.equal(options.stacks, 3);
});

test('a value of --set is read as JSON where that works, else as text', () => {
  const { settings } = readArguments([
    ...['--set', 'a.minutes=5'],
    ...['--set', 'a.enabled=true'],
    ...['--set', 'a.calendar=Hijri'],
    ...['--set', 'a.formula=x=y'],
    ...['--set', 'a.empty='],
  ]);
  assert.deepEqual(settings, [
    { key: 'a.minutes', value: 5 },
    { key: 'a.enabled', value: true },
    { key: 'a.calendar', value: 'Hijri' },
    { key: 'a.formula', value: 'x=y' },
    { key: 'a.empty', value: '' },
  ]);
});

test('arguments that are not options, and all after --, go to Playwright in their order', () => {
  const options = readArguments([
    'e2e/home.spec.ts',
    ...['--stacks', '2', 'e2e/layout.spec.ts'],
    ...['--', '--grep', 'parent', '--stacks'],
  ]);
  assert.equal(options.stacks, 2);
  assert.deepEqual(options.playwright, [
    'e2e/home.spec.ts',
    'e2e/layout.spec.ts',
    '--grep',
    'parent',
    '--stacks',
  ]);
});

test('an unknown option is refused', () => {
  refused(['--stack', '2'], /--stack/);
  refused(['-g', 'parent'], /-g/);
});

test('a missing value is refused', () => {
  refused(['--api'], /--api/);
  refused(['--api', '--keep'], /--api/);
  refused(['--api='], /--api/);
  refused(['--set'], /--set/);
  refused(['--set', 'a.minutes'], /key=value/);
  refused(['--set', '=5'], /key=value/);
});

test('a number of stacks that is not a whole number above zero is refused', () => {
  for (const stacks of ['0', '-1', '1.5', 'two', '', '1e3']) {
    refused([`--stacks=${stacks}`], /--stacks/);
  }
});

test('--keep runs no tests, so it is refused with Playwright arguments and with more stacks', () => {
  assert.equal(readArguments(['--keep']).keep, true);
  refused(['--keep', 'e2e/home.spec.ts'], /--keep/);
  refused(['--keep', '--', '--headed'], /--keep/);
  refused(['--keep', '--stacks', '2'], /--keep/);
});
