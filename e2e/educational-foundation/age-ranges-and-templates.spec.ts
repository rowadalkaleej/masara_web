import { Page } from '@playwright/test';
import { ApiAs, asHeadSupervisor, choose, code, expect, test } from '../support';

const RANGES = '/api/v1/catalog/age-ranges';
const TEMPLATES = '/api/v1/catalog/iep-templates';
/** The ranges of this spec are far above any student's age, to stay clear of real ones. */
const [START, MIDDLE, END] = [1000, 1040, 1080];
/** Each test has ranges of its own, by the start of their codes. */
const MOVED = 'E2ERANGE';
const LINKED = 'E2EFORTPL';

/** Active ranges never overlap, so those of an earlier run make room. */
async function deactivateRanges(api: ApiAs, prefix: string) {
  const { items } = await api.get<{ items: { id: string; code: string }[] }>(
    `${RANGES}?status=active&search=${prefix}&page=1&pageSize=100`,
  );
  for (const { id } of items) await api.send('post', `${RANGES}/${id}/deactivate`, null);
}

async function makeRange(api: ApiAs, prefix: string, startMonths: number, endMonths: number) {
  const entry = code(prefix);
  const { id } = await api.post<{ id: string }>(RANGES, {
    code: entry,
    nameAr: `ع ${entry}`,
    nameEn: `N ${entry}`,
    attributes: { startMonths, endMonths },
  });
  return { id, name: `N ${entry}` };
}

/** What a page or a card says beside this label. */
const valueOf = (page: Page, label: string) =>
  page
    .getByRole('term')
    .filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) })
    .locator('xpath=following-sibling::dd[1]');
/** The card of an entry in its list, and the link that covers it. */
const cardOf = (page: Page, name: string) => page.getByRole('article').filter({ hasText: name });
const openCard = (page: Page, name: string) =>
  page.getByRole('link', { name: `View details ${name}` });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

// The cards start at birth and name the ages without a range. The page of a range shows what is linked to it, cancel puts
// every value back, and the range that touches a moved end follows.
test('moving the end of an age range moves the start of the next one', async ({
  page,
  request,
}) => {
  const api = await asHeadSupervisor(page, request, 'ranges');
  await deactivateRanges(api, MOVED);
  const first = await makeRange(api, `${MOVED}A`, START, MIDDLE);
  const second = await makeRange(api, `${MOVED}B`, MIDDLE, END);
  const linked = code('ACR');
  await api.post('/api/v1/catalog/accommodations', {
    code: linked,
    nameAr: `ع ${linked}`,
    nameEn: `N ${linked}`,
    attributes: { type: 'Homework' },
    links: { ageRanges: [first.id] },
  });

  await page.goto('/catalog/age-ranges');
  await expect(cardOf(page, first.name)).toContainText(
    '83 years and 4 months to 86 years and 8 months',
  );
  await expect(page.locator('.cards > li').first()).toContainText('birth to');
  await expect(
    page.getByText(/^No range for the ages .+ to 83 years and 4 months\.$/),
  ).toBeVisible();

  await openCard(page, first.name).click();
  await expect(page).toHaveURL(new RegExp(`/catalog/age-ranges/${first.id}$`));
  await expect(page.getByRole('heading', { name: first.name })).toBeVisible();
  await expect(valueOf(page, 'Start')).toHaveText('83 years and 4 months');
  await expect(valueOf(page, 'End')).toHaveText('86 years and 8 months');
  await expect(page.getByRole('heading', { name: 'Accommodations (1)' })).toBeVisible();
  await expect(page.getByRole('link', { name: `N ${linked}` })).toBeVisible();

  const end = page.getByRole('spinbutton', { name: 'End' });
  await button(page, 'Edit').click();
  await end.fill('1060');
  // Back asks first, and whoever stays has their changes.
  await page.evaluate(() => history.back());
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(end).toHaveValue('1060');
  await button(page, 'Cancel').click();
  await expect(valueOf(page, 'End')).toHaveText('86 years and 8 months');

  await button(page, 'Edit').click();
  await end.fill(`${END}`);
  // The message itself, which takes the focus, and not the sentence in it.
  const overlap = page
    .getByRole('status')
    .locator('p', { hasText: `overlap the range "${second.name}".` });
  await expect(overlap).toBeVisible();
  // The API has the last word, and the reason gets the focus.
  await button(page, 'Save').click();
  await expect(overlap).toBeFocused();
  await end.fill('1050');
  await expect(
    page.getByText(`"${second.name}" will start at 87 years and 6 months.`),
  ).toBeVisible();
  await button(page, 'Save').click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(valueOf(page, 'Start')).toHaveText('83 years and 4 months');
  await expect(valueOf(page, 'End')).toHaveText('87 years and 6 months');

  await page.getByRole('link', { name: 'Age ranges', exact: true }).click();
  await expect(cardOf(page, second.name)).toContainText('87 years and 6 months to 90 years');
  await openCard(page, second.name).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: second.name })).toBeVisible();
  await expect(valueOf(page, 'Start')).toHaveText('87 years and 6 months');
  await expect(valueOf(page, 'End')).toHaveText('90 years');
  await expect(page.getByText('Nothing is linked to this range yet.')).toBeVisible();

  // The address of a chosen range from before each had its own page.
  await page.goto(`/catalog/age-ranges?range=${first.id}`);
  await expect(page).toHaveURL(new RegExp(`/catalog/age-ranges/${first.id}$`));
  await expect(page.getByRole('heading', { name: first.name })).toBeVisible();

  await deactivateRanges(api, MOVED);
});

// The page of a template is its form too, and the whole template is saved once.
test('a new IEP template is written on its page', async ({ page, request }) => {
  await asHeadSupervisor(page, request, 'templates');
  const entry = code('TPL');
  await page.goto('/catalog/iep-templates/new');
  await page.getByRole('textbox', { name: 'Code' }).fill(entry);
  await page.getByRole('textbox', { name: 'Name (Arabic)' }).fill(`ع ${entry}`);
  await page.getByRole('textbox', { name: 'Name (English)' }).fill(`N ${entry}`);

  const set = (setting: string, value: string) =>
    page
      .getByRole('radiogroup', { name: setting })
      .getByRole('radio', { name: value, exact: true })
      .check();
  await set('Family role', 'Required before activation');
  await set('Behaviour plan', 'Shown');
  await set('Transition plan', 'Required before activation');
  await set('Consultation', 'Hidden');
  await set('Length', 'A number of months');
  await page.getByRole('spinbutton', { name: 'Number of months' }).fill('6');
  await button(page, 'Save').click();

  await expect(page.getByRole('heading', { name: `N ${entry}` })).toBeVisible();
  // Read again from the API: what is shown is what was saved.
  await expect(page).toHaveURL(/\/catalog\/iep-templates\/[0-9a-f-]{36}$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: `N ${entry}` })).toBeVisible();
  for (const [label, value] of [
    ['Length', '6 months'],
    ['Family role', 'Required before activation'],
    ['Behaviour plan', 'Shown'],
    ['Transition plan', 'Required before activation'],
    ['Consultation', 'Hidden'],
  ]) {
    await expect(valueOf(page, label)).toHaveText(value);
  }
});

// The first template that is linked to a range is its default until another one is chosen.
test('a template is made the default of its age range, and found by it', async ({
  page,
  request,
}) => {
  const api = await asHeadSupervisor(page, request, 'defaults');
  await deactivateRanges(api, LINKED);
  const range = await makeRange(api, LINKED, 1180, 1190);
  const offered = await api.get<{ isStandard: boolean; settings: Record<string, unknown> }[]>(
    `${TEMPLATES}/offered`,
  );
  // A setting that is off has no value, and the API takes none for it.
  const attributes = Object.fromEntries(
    Object.entries(offered.find((t) => t.isStandard)!.settings).filter(([, v]) => v !== null),
  );
  const make = async (prefix: string, ageRanges: string[]) => {
    const entry = code(prefix);
    await api.post(TEMPLATES, {
      code: entry,
      nameAr: `ع ${entry}`,
      nameEn: `N ${entry}`,
      attributes,
      links: { ageRanges },
    });
    return `N ${entry}`;
  };
  const first = await make('TPLONE', [range.id]);
  const second = await make('TPLTWO', [range.id]);
  const everyAge = await make('TPLALL', []);

  await page.goto('/catalog/iep-templates');
  await expect(cardOf(page, first)).toContainText(`Default ${range.name}`);
  await expect(cardOf(page, second)).toContainText('Active');

  await openCard(page, second).click();
  await button(page, `Make default for "${range.name}"`).click();
  await expect(
    page.getByText(`This template is now the default of "${range.name}".`),
  ).toBeVisible();
  await expect(button(page, `Make default for "${range.name}"`)).toHaveCount(0);

  await page.getByRole('link', { name: 'IEP templates', exact: true }).click();
  await choose(page.getByRole('combobox', { name: 'Age range' }), range.name);
  await expect(page).toHaveURL(new RegExp(`ageRange=${range.id}$`));
  await expect(page.getByRole('article').first()).toContainText(second);
  await expect(cardOf(page, second)).toContainText(`Default ${range.name}`);
  await expect(cardOf(page, first)).toContainText('Active');
  await expect(cardOf(page, everyAge)).toContainText('All ages');

  // The search and the filters work together, and are still there on the way back from a template.
  const search = page.getByRole('textbox', { name: 'Search' });
  await search.fill(first.slice(2));
  await expect(page.getByRole('article')).toHaveCount(1);
  await openCard(page, first).click();
  await expect(page.getByRole('heading', { name: first })).toBeVisible();
  await page.goBack();
  await expect(search).toHaveValue(first.slice(2));
  await expect(page.getByRole('article')).toHaveCount(1);
  await choose(page.getByRole('combobox', { name: 'Status' }), 'Inactive');
  await expect(page.getByText('No template matches the search and the filters.')).toBeVisible();

  await deactivateRanges(api, LINKED);
});
