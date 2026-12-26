import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ApiAs, admin, expect, test } from './support';

interface Json {
  [key: string]: Json | string;
}

const lookup = (tree: Json, path: string): unknown =>
  path.split('.').reduce<unknown>((node, part) => (node as Json | undefined)?.[part], tree);

// Every setting a module registers is shown by its translated label and description, in both languages:
// a new setting without them would show its raw key on the Settings page.
test('every setting has an Arabic and an English label and description', async ({ request }) => {
  const { email, password } = admin();
  const api = await ApiAs.signIn(request, email, password);
  const settings = await api.get<{ key: string; labelKey: string; descriptionKey: string }[]>(
    '/api/v1/configuration/settings/global',
  );
  expect(settings.length).toBeGreaterThan(0);

  for (const language of ['ar', 'en']) {
    const file = join(process.cwd(), 'public', 'i18n', 'configuration', `${language}.json`);
    const translations = JSON.parse(readFileSync(file, 'utf8')) as Json;
    const missing = settings
      .flatMap((s) => [s.labelKey, s.descriptionKey])
      .filter((key) => typeof lookup(translations, key) !== 'string');
    expect(missing, `${language}: ${missing.join(', ')}`).toEqual([]);
  }
});
