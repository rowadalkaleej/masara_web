import { APIRequestContext, Page } from '@playwright/test';
import { AHMED, ApiAs, expect, run, signIn, test } from '../support';

const RANGES = '/api/v1/catalog/age-ranges';
/** The ranges of this spec are far above any student's age, to stay clear of real ones. */
const PREFIX = 'E2ERANGE';
const [START, MIDDLE, END] = [1000, 1040, 1080];

const code = (prefix: string) =>
  `${prefix}${run}`
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 20);

/** Signs in as a new Head Supervisor, the only maintainer of the special education catalog. */
async function asHeadSupervisor(page: Page, request: APIRequestContext, name: string) {
  const email = `${name}.${run}@demo.masara.local`;
  const password = 'Catalog#2026-pass';
  const api = await (await ApiAs.signIn(request, AHMED)).createHeadSupervisor(email, password);
  await signIn(page, email, password);
  return api;
}

/** Active ranges never overlap, so those of an earlier run make room. */
async function deactivateRanges(api: ApiAs) {
  const { items } = await api.get<{ items: { id: string; code: string }[] }>(
    `${RANGES}?status=active&search=${PREFIX}&page=1&pageSize=100`,
  );
  for (const { id } of items) await api.send('post', `${RANGES}/${id}/deactivate`, null);
}

// The ruler: the arrow keys go along it, and the range that touches a moved end follows.
test('moving the end of an age range moves the start of the next one', async ({
  page,
  request,
}) => {
  const api = await asHeadSupervisor(page, request, 'ranges');
  await deactivateRanges(api);
  const make = async (letter: string, startMonths: number, endMonths: number) => {
    const entry = code(`${PREFIX}${letter}`);
    const { id } = await api.post<{ id: string }>(RANGES, {
      code: entry,
      nameAr: `ع ${entry}`,
      nameEn: `N ${entry}`,
      attributes: { startMonths, endMonths },
    });
    return { id, name: `N ${entry}` };
  };
  const first = await make('A', START, MIDDLE);
  const second = await make('B', MIDDLE, END);

  await page.goto(`/catalog/age-ranges?range=${first.id}`);
  await expect(page.getByRole('heading', { name: first.name })).toBeVisible();
  await page.getByLabel('Move the end (months)').fill('1050');
  await expect(page.getByText(`"${second.name}" will start there.`)).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();

  await page.getByRole('button', { name: first.name }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('heading', { name: second.name })).toBeVisible();
  await expect(page.locator('dd').first()).toHaveText('87 years and 6 months');

  await deactivateRanges(api);
});

// The template page: a value changes where it stands in its sentence, and the whole template is saved once.
test('a new IEP template is written by tapping the values of its sentences', async ({
  page,
  request,
}) => {
  await asHeadSupervisor(page, request, 'templates');
  const entry = code('TPL');
  await page.goto('/catalog/iep-templates/new');
  await page.locator('#code').fill(entry);
  await page.locator('#nameAr').fill(`ع ${entry}`);
  await page.locator('#nameEn').fill(`N ${entry}`);

  await page.getByRole('button', { name: /^Family role:/ }).click();
  await page.getByRole('radio', { name: 'required before activation' }).check();
  await page.getByRole('button', { name: /^Length:/ }).click();
  await page.getByRole('radio', { name: 'a number of months' }).check();
  await page.getByRole('spinbutton', { name: 'Number of months' }).fill('6');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('heading', { name: `N ${entry}` })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Length: 6 months' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Family role: required before activation' }),
  ).toBeVisible();
});
