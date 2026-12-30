import { Page } from '@playwright/test';
import {
  AHMED,
  ApiAs,
  RAW,
  SARA,
  asHeadSupervisor,
  choose,
  code,
  expect,
  newSession,
  run,
  signIn,
  switchBranch,
  test,
} from '../support';

const confirm = (page: Page) =>
  page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();

// v2:AC-001/002: a catalog definition is created, shown, deactivated and stays listed.
test('a developmental domain is created, then deactivated without being deleted', async ({
  page,
  request,
}) => {
  const domain = code('DOM');
  await asHeadSupervisor(page, request, 'domains');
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

// Special education catalog: a diagnosis is added under a category and opens on its own page, where it is
// deactivated and reactivated, with every change in its history. It can be deleted while nothing uses it.
test('a medical diagnosis is created under a category, deactivated and reactivated', async ({
  page,
  request,
}) => {
  const category = code('CAT');
  const diagnosis = code('DX');
  const api = await asHeadSupervisor(page, request, 'diagnoses');
  const { id } = await api.post<{ id: string }>('/api/v1/catalog/medical-categories', {
    code: category,
    nameAr: `فئة ${run}`,
    nameEn: `Category ${run}`,
  });

  await page.goto(`/catalog/medical-diagnoses/new?parentId=${id}`);
  await page.locator('#code').fill(diagnosis);
  await page.locator('#nameAr').fill(`تشخيص ${run}`);
  await page.locator('#nameEn').fill(`Diagnosis ${run}`);
  await page.locator('#attr-icd10').fill('F84.0');
  await page.getByRole('button', { name: 'Add sub-type' }).click();
  await page.getByRole('textbox', { name: 'Code 1' }).fill('WITH_ID');
  await page.getByRole('textbox', { name: 'Name (Arabic) 1' }).fill('نوع');
  await page.getByRole('textbox', { name: 'Name (English) 1' }).fill('Sub-type');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('heading', { name: `Diagnosis ${run}` })).toBeVisible();
  await expect(page.getByText('F84.0')).toBeVisible();
  await expect(page.getByText('WITH_ID')).toBeVisible();
  await expect(page.getByRole('link', { name: `Category ${run}` })).toBeVisible();

  // Made by hand, so it does not wait for a review.
  await expect(page.getByText('Not reviewed')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mark reviewed' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Deactivate' }).click();
  await confirm(page);
  await expect(page.getByText('Deactivated.')).toBeVisible();
  await page.getByRole('button', { name: 'Activate', exact: true }).click();
  await confirm(page);
  await expect(page.getByText('Activated.', { exact: true })).toBeVisible();

  await page.getByRole('tab', { name: 'Usage' }).click();
  await expect(page.getByText('Nothing uses this item.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(1);

  await page.getByRole('tab', { name: 'History' }).click();
  const rows = page.locator('app-audit-table tbody tr');
  await expect(rows).toHaveCount(3);
  // From and to, with an arrow (an icon) between them.
  await expect(rows.nth(0).locator('bdi')).toHaveText(['Inactive', 'Active']);
  await expect(rows.nth(1).locator('bdi')).toHaveText(['Active', 'Inactive']);
  await expect(rows.nth(2)).toContainText('Created');
});

// v2:AC-010…012 (one calendar): a year is activated once for every branch; only one year is active.
test('an academic year is activated for the whole organization', async ({ page, request }) => {
  const api = await ApiAs.signIn(request, AHMED);
  const years = await api.get<{ id: string; status: string }[]>('/api/v1/education/academic-years');
  const active = years.find((y) => y.status === 'Active');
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
  try {
    if (active) {
      // Another year is active: activating this one is refused until that one is completed.
      await page.goto(`/education/academic-years/${year.id}`);
      await page.getByRole('button', { name: 'Activate', exact: true }).click();
      await confirm(page);
      await expect(
        page.getByText('Another academic year is active. Complete it first.'),
      ).toBeVisible();
      await api.post(`/api/v1/education/academic-years/${active.id}/complete`, null);
    }

    await page.goto(`/education/academic-years/${year.id}`);
    await page.getByRole('button', { name: 'Activate', exact: true }).click();
    await confirm(page);
    await expect(page.getByText('Academic year saved.')).toBeVisible();
    await expect(page.locator('.step.current')).toHaveText('Active');
  } finally {
    await api.post(`/api/v1/education/academic-years/${year.id}/complete`, null);
    if (active) {
      await api.post(`/api/v1/education/academic-years/${active.id}/activate`, null);
    }
  }
});

// v2:AC-021: a group is created for the active branch (facilities were removed on 2026-12-10).
test('a group is created for the active branch', async ({ page, request }) => {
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

  await page.goto('/education/groups/new');
  await choose(page.locator('#academicYearId'), `Groups year ${run}`);
  await page.locator('#code').fill(group);
  await page.locator('#nameAr').fill(`مجموعة ${run}`);
  await page.locator('#nameEn').fill(`Group ${run}`);
  await page.locator('#capacity').fill('10');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Group saved.')).toBeVisible();
  await expect(page.locator('#defaultFacilityId')).toHaveCount(0);

  await page.goto('/education/groups');
  await page.getByRole('link', { name: group }).click();
  const history = page.locator('app-audit-table');
  await expect(history).toContainText(`Groups year ${run}`);
  await expect(history).toContainText('Planned');
  await expect(history).not.toContainText(RAW);
});

// One organization: a subject made once is listed in every branch.
test('a subject created once is listed in two branches', async ({ page, request }) => {
  const subject = code('SUB');
  const api = await ApiAs.signIn(request, AHMED);
  await api.post('/api/v1/education/subjects', {
    code: subject,
    nameAr: `مادة ${run}`,
    nameEn: `Subject ${run}`,
  });

  await signIn(page, SARA);
  for (const branch of [/Riyadh/, /Jeddah/]) {
    await switchBranch(page, branch);
    await page.goto('/education/subjects');
    await page.getByPlaceholder('Search by code or name').fill(subject);
    await expect(page.getByRole('link', { name: subject })).toBeVisible();
  }
});

// The API gives the history of a module to who may read it in the whole organization. A Branch Manager holds the same permission in her
// branch, where it would lead to the forbidden page.
test('the history of a module is linked to for who may read it in the whole organization', async ({
  page,
  browser,
}) => {
  /** Opens the page, and waits until the app knows what this person may do in the whole organization. */
  const open = async (as: Page, path: string, list: string) => {
    const known = as.waitForResponse(
      (r) => r.url().includes('/me/permissions') && !r.request().headers()['x-branch-id'],
    );
    await as.goto(path);
    await known;
    await expect(as.locator(`a[href="${path}/${list}"]`).first()).toBeVisible();
    return as.locator(`a[href="${path}/history"]`);
  };
  const administrator = await newSession(browser);
  await signIn(page, SARA);
  // In Jeddah she is a teacher, who does not hold it at all.
  await switchBranch(page, /Riyadh/);
  await signIn(administrator, AHMED);

  for (const [path, list] of [
    ['/education', 'groups'],
    ['/catalog', 'goals'],
  ]) {
    await expect(await open(page, path, list)).toHaveCount(0);
    await (await open(administrator, path, list)).click();
    await expect(administrator).toHaveURL(`${path}/history`);
    await expect(administrator.locator('app-audit-table')).toBeVisible();
  }
});
