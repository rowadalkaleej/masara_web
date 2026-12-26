import { parseArgs } from 'node:util';

export const USAGE = `Usage:
  npm run e2e:stack -- [--api <folder>] [--stacks <n>] [--set <key>=<value>]... [--keep] [-- <playwright args>]`;

export class UsageError extends Error {}

/** Reads the command line, and throws a UsageError for one that makes no sense. */
export function readArguments(args) {
  const { values, positionals } = parse(args);

  if (values.api === '') throw new UsageError('--api needs a folder.');
  if (!/^[1-9]\d*$/.test(values.stacks)) {
    throw new UsageError(`--stacks needs a whole number above zero, not "${values.stacks}".`);
  }
  const stacks = Number(values.stacks);
  if (values.keep && positionals.length) {
    throw new UsageError('--keep runs no tests, so it takes no Playwright arguments.');
  }
  if (values.keep && stacks > 1) throw new UsageError('--keep works with one stack only.');

  return {
    api: values.api,
    stacks,
    settings: values.set.map(readSetting),
    keep: values.keep,
    playwright: positionals,
  };
}

function parse(args) {
  try {
    return parseArgs({
      args,
      allowPositionals: true,
      options: {
        api: { type: 'string', default: '../masara_api' },
        stacks: { type: 'string', default: '1' },
        set: { type: 'string', multiple: true, default: [] },
        keep: { type: 'boolean', default: false },
      },
    });
  } catch (error) {
    throw new UsageError(error.message);
  }
}

function readSetting(text) {
  const [, key, value] = /^([^=]+)=(.*)$/s.exec(text) ?? [];
  if (!key) throw new UsageError(`--set needs key=value, not "${text}".`);
  try {
    return { key, value: JSON.parse(value) };
  } catch {
    return { key, value };
  }
}
