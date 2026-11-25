import { Page } from '@playwright/test';
import { AHMED, ApiAs, expect, run, signIn, test } from '../support';

const confirm = (page: Page) =>
  page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
const code = (prefix: string) =>
  `${prefix}${run}`
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 20);

// v2:AC-001/002: a catalog definition is created, shown, deactivated and stays listed.
test('a developmental domain is created, then deactivated without being deleted', async ({
  page,
}) => {
  const domain = code('DOM');
  await signIn(page, AHMED);
  await page.goto('/catalog/domains/new');
  await page.locator('#code').fill(domain);
  await page.locator('#nameAr').fill(`مجال ${run}`);
  await page.locator('#nameEn').fill(`Domain ${run}`);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(page.getByRole('heading', { name: `Domain ${run}` })).toBeVisible();

  await page.getByRole('button', { name: 'Deactivate' }).click();
  await confirm(page);
  await expect(page.getByText('Deactivated.')).toBeVisible();

  await page.goto('/catalog/domains');
  await page.getByPlaceholder('Search by code or name').fill(domain);
  await expect(page.getByRole('link', { name: domain })).toBeVisible();
});

// v2:AC-010…012: a year is activated by the company and started by the branch.
test('a company year is activated and started in the branch calendar', async ({
  page,
  request,
}) => {
  const api = await ApiAs.signIn(request, AHMED);
  const start = 2040 + (Date.now() % 50);
  const year = await api.post<{ id: string }>('/api/v1/education/academic-years', {
    nameAr: `عام ${run}`,
    nameEn: `Year ${run}`,
    startDate: `${start}-09-01`,
    endDate: `${start + 1}-06-30`,
    descriptionAr: null,
    descriptionEn: null,
  });

  await signIn(page, AHMED);
  await page.goto(`/education/academic-years/${year.id}`);
  await page.getByRole('button', { name: 'Activate', exact: true }).click();
  await confirm(page);
  await expect(page.getByText('Academic year saved.')).toBeVisible();

  await page.goto('/education/branch-calendar');
  const card = page.locator('section.year', { hasText: `Year ${run}` });
  await card.getByRole('button', { name: /Start year|Close current and start/ }).click();
  await confirm(page);
  await expect(page.getByText('Branch calendar updated.')).toBeVisible();
  await expect(card.getByText('Current', { exact: true })).toBeVisible();
});

// v2:AC-020/021: a facility and a group are created for the active branch.
test('a facility is created, then a group uses it as its default room', async ({
  page,
  request,
}) => {
  const facility = code('RM');
  const group = code('GR');
  // Its own planned year: the first year listed may already be closed in Riyadh by an earlier run.
  const start = 2100 + (Date.now() % 50);
  const api = await ApiAs.signIn(request, AHMED);
  await api.post('/api/v1/education/academic-years', {
    nameAr: `عام المجموعات ${run}`,
    nameEn: `Groups year ${run}`,
    startDate: `${start}-09-01`,
    endDate: `${start + 1}-06-30`,
    descriptionAr: null,
    descriptionEn: null,
  });
  await signIn(page, AHMED);

  await page.goto('/education/facilities/new');
  await page.locator('#code').fill(facility);
  await page.locator('#facilityTypeId').click();
  await page.getByRole('option').first().click();
  await page.locator('#nameAr').fill(`غرفة ${run}`);
  await page.locator('#nameEn').fill(`Room ${run}`);
  await page.locator('#capacity').fill('8');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Facility saved.')).toBeVisible();
  await expect(page.getByRole('heading', { name: `Room ${run}` })).toBeVisible();

  await page.goto('/education/groups/new');
  await page.locator('#academicYearId').click();
  await page.getByRole('option', { name: `Groups year ${run}` }).click();
  await page.locator('#code').fill(group);
  await page.locator('#nameAr').fill(`مجموعة ${run}`);
  await page.locator('#nameEn').fill(`Group ${run}`);
  await page.locator('#groupTypeId').click();
  await page.getByRole('option').first().click();
  await page.locator('#capacity').fill('10');
  await page.locator('#defaultFacilityId').click();
  await page.getByRole('option', { name: new RegExp(facility) }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Group saved.')).toBeVisible();
  // The room holds fewer students than the group: saved, with a warning.
  await expect(
    page.getByText("The default facility holds fewer students than the group's capacity.").first(),
  ).toBeVisible();
});

// v2:AC-015: the offerings matrix saves a branch's selection after the summary confirm.
test('a subject is offered in the branch from the offerings matrix', async ({ page }) => {
  await signIn(page, AHMED);
  await page.goto('/education/offerings');
  await page.getByRole('tab', { name: 'Subjects' }).click();
  const cell = page.locator('button[data-cell]').first();
  await cell.click();
  await page.getByRole('button', { name: 'Save' }).click();
  await confirm(page);
  await expect(page.getByText('Changes saved.')).toBeVisible();
});
