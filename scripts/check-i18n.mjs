// Arabic and English must have the same keys in every scope of public/i18n: a missing one shows as a raw key.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] ?? 'public/i18n';

const keysOf = (value, prefix = '') =>
  Object.entries(value).flatMap(([key, v]) =>
    v !== null && typeof v === 'object' ? keysOf(v, `${prefix}${key}.`) : [`${prefix}${key}`],
  );

const scopes = readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

const problems = [];
for (const scope of ['', ...scopes]) {
  const files = { ar: join(root, scope, 'ar.json'), en: join(root, scope, 'en.json') };
  const missing = Object.values(files).filter((file) => !existsSync(file));
  if (missing.length) {
    problems.push(...missing.map((file) => `${file} does not exist`));
    continue;
  }
  const keys = Object.fromEntries(
    Object.entries(files).map(([lang, file]) => [
      lang,
      new Set(keysOf(JSON.parse(readFileSync(file, 'utf8')))),
    ]),
  );
  for (const [lang, other] of [
    ['ar', 'en'],
    ['en', 'ar'],
  ]) {
    for (const key of keys[other]) {
      if (!keys[lang].has(key)) problems.push(`${files[lang]} has no "${key}"`);
    }
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Arabic and English have the same keys in ${scopes.length + 1} scopes.`);
