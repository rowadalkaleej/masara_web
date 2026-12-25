import { ApiAs, asHeadSupervisor, code, expect, test } from '../support';

const RANGES = '/api/v1/catalog/age-ranges';
/** The ranges of this spec are far above any student's age, to stay clear of real ones. */
const PREFIX = 'E2ERANGE';
const [START, MIDDLE, END] = [1000, 1040, 1080];

/** Active ranges never overlap, so those of an earlier run make room. */
async function deactivateRanges(api: ApiAs) {
  const { items } = await api.get<{ items: { id: string; code: string }[] }>(
    `${RANGES}?status=active&search=${PREFIX}&page=1&pageSize=100`,
  );
  for (const { id } of items) await api.send('post', `${RANGES}/${id}/deactivate`, null);
}

// The ruler: it starts at birth, shows what is linked to the chosen range, the arrow keys go along it, and the range
// that touches a moved end follows.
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
  const linked = code('ACR');
  await api.post('/api/v1/catalog/accommodations', {
    code: linked,
    nameAr: `ع ${linked}`,
    nameEn: `N ${linked}`,
    attributes: { type: 'Homework' },
    links: { ageRanges: [first.id] },
  });

  await page.goto(`/catalog/age-ranges?range=${first.id}`);
  await expect(page.getByRole('heading', { name: first.name })).toBeVisible();
  const segments = page
    .getByRole('region', { name: 'Ruler of the age ranges' })
    .locator('.ruler li');
  await expect(segments.first()).toContainText('birth to');
  await expect(segments.filter({ hasText: first.name })).toContainText(
    '83 years and 4 months to 86 years and 8 months',
  );
  const ages = page.locator('dd');
  await expect(ages).toHaveText(['83 years and 4 months', '86 years and 8 months']);
  await expect(page.getByRole('heading', { name: 'Accommodations (1)' })).toBeVisible();
  await expect(page.getByRole('link', { name: `N ${linked}` })).toBeVisible();

  await page.getByLabel('Move the end (months)').fill('1050');
  await expect(page.getByText(`"${second.name}" will start there.`)).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(ages).toHaveText(['83 years and 4 months', '87 years and 6 months']);
  await expect(segments.filter({ hasText: second.name })).toContainText(
    '87 years and 6 months to 90 years',
  );

  await page.getByRole('button', { name: first.name }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('heading', { name: second.name })).toBeVisible();
  await expect(ages).toHaveText(['87 years and 6 months', '90 years']);
  await expect(page.getByText('Nothing is linked to this range yet.')).toBeVisible();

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
  await page.getByRole('button', { name: /^Behaviour plan:/ }).click();
  await page.getByRole('radio', { name: 'shown' }).check();
  await page.getByRole('button', { name: /^Transition plan:/ }).click();
  await page.getByRole('radio', { name: 'required before activation' }).check();
  await page.getByRole('button', { name: /^Consultation:/ }).click();
  await page.getByRole('radio', { name: 'hidden' }).check();
  await page.getByRole('button', { name: /^Length:/ }).click();
  await page.getByRole('radio', { name: 'a number of months' }).check();
  await page.getByRole('spinbutton', { name: 'Number of months' }).fill('6');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('heading', { name: `N ${entry}` })).toBeVisible();
  // Read again from the API: what is shown is what was saved.
  await expect(page).toHaveURL(/\/catalog\/iep-templates\/[0-9a-f-]{36}$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: `N ${entry}` })).toBeVisible();
  for (const value of [
    'Length: 6 months',
    'Family role: required before activation',
    'Behaviour plan: shown',
    'Transition plan: required before activation',
    'Consultation: hidden',
  ]) {
    await expect(page.getByRole('button', { name: value })).toBeVisible();
  }
});
