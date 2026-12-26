import { Page } from '@playwright/test';
import {
  AHMED,
  ApiAs,
  MOHAMED,
  applicant,
  asHeadSupervisor,
  code,
  expect,
  expectNoViolations,
  run,
  signIn,
  switchBranch,
  test,
} from '../support';

/**
 * Record a medical diagnosis (masara_docs#67) and attach its files (masara_docs#68). A new Head Supervisor adds the
 * records: they may act for a student of any branch. Ahmed, the Organization Administrator, registers the student and
 * reads the page. Mohamed, a Specialist who is not on a care team, is not offered it. Every name and number here is
 * made up.
 */

/** A medical diagnosis of the catalog with one sub-type, in a category of its own. Answers with their names. */
async function inCatalog(api: ApiAs, prefix: string) {
  const category = `Category ${prefix} ${run}`;
  const diagnosis = `Diagnosis ${prefix} ${run}`;
  const subtype = `Sub-type ${prefix} ${run}`;
  const { id: parentId } = await api.post<{ id: string }>('/api/v1/catalog/medical-categories', {
    code: code(`${prefix}C`),
    nameAr: `فئة ${prefix} ${run}`,
    nameEn: category,
  });
  await api.post('/api/v1/catalog/medical-diagnoses', {
    code: code(`${prefix}D`),
    nameAr: `تشخيص ${prefix} ${run}`,
    nameEn: diagnosis,
    parentId,
    attributes: {
      subtypes: [{ code: 'S1', nameAr: `نوع ${prefix} ${run}`, nameEn: subtype }],
    },
  });
  return { category, diagnosis, subtype };
}

const records = (page: Page) => page.locator('app-medical-diagnosis-record');

const tags = (page: Page, index = 0) => records(page).nth(index).locator('app-tag');

/** Attaches a small PDF to the first record. */
async function attach(page: Page, name: string, kind: string) {
  await records(page).first().getByRole('button', { name: 'Attach a file' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#attach-file').setInputFiles({
    name,
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
  });
  await dialog.locator('#attach-kind').click();
  await page.getByRole('option', { name: kind, exact: true }).click();
  await dialog.getByRole('button', { name: 'Attach a file' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(records(page).first().getByRole('button', { name })).not.toHaveCount(0);
}

/** Opens the student file and waits for the answer about the missing report. */
async function openStudentFile(page: Page, studentId: string) {
  const answer = page.waitForResponse((r) => r.url().endsWith(`/${studentId}/report-mark`));
  await page.goto(`/students/${studentId}`);
  expect((await answer).ok()).toBeTruthy();
}

/** Opens the form and picks a diagnosis from the catalog. */
async function startRecord(page: Page, diagnosis: string) {
  await page.getByRole('button', { name: 'Add a medical diagnosis' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#medical-diagnosis').fill(diagnosis);
  await page.getByRole('option', { name: diagnosis }).click();
  return dialog;
}

test('a new report is a new record, and the old one no longer applies', async ({
  page,
  request,
}) => {
  const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'Medical');
  const api = await asHeadSupervisor(page, request, 'medical');
  const first = await inCatalog(api, 'MA');
  const second = await inCatalog(api, 'MB');

  await page.goto(`/students/${studentId}`);
  await page.getByRole('link', { name: 'Diagnosis page' }).click();
  await expect(page).toHaveURL(`/diagnosis/students/${studentId}`);
  await expect(page.getByText('No medical diagnosis on file.')).toBeVisible();

  // Only the diagnosis is required.
  await page.getByRole('button', { name: 'Add a medical diagnosis' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('dialog').getByText('This field is required.')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  let dialog = await startRecord(page, first.diagnosis);
  await expect(dialog.getByText(first.category)).toBeVisible();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(records(page)).toHaveCount(1);
  await expect(records(page).first()).toContainText(first.category);
  await expect(tags(page)).toHaveText(['Current', 'Report missing']);

  // The new report, with its sub-type, severity and code.
  dialog = await startRecord(page, second.diagnosis);
  await dialog.locator('#medical-subtype').click();
  await page.getByRole('option', { name: second.subtype }).click();
  await dialog.locator('#medical-severity').click();
  await page.getByRole('option', { name: 'Moderate', exact: true }).click();
  await dialog.locator('#medical-report-code').fill('F00.0 as written');
  await expectNoViolations(page, 'medical diagnosis form', 'app-add-medical-diagnosis-dialog');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(records(page)).toHaveCount(2);
  await expect(records(page).first()).toContainText(second.subtype);
  await expect(records(page).first()).toContainText('F00.0 as written');

  await records(page).nth(1).getByRole('button', { name: 'No longer applies' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'No longer applies' }).click();
  await expect(tags(page, 1)).toHaveText(['No longer applies', 'Report missing']);

  // Both stay on the page, the newest first, and the old one cannot be marked again.
  await page.reload();
  await expect(records(page).locator('h3')).toHaveText([second.diagnosis, first.diagnosis]);
  await expect(records(page).nth(1).getByRole('button', { name: 'No longer applies' })).toHaveCount(
    0,
  );
  await expectNoViolations(page, 'diagnosis page');
});

test('only the diagnosis is required, and "report missing" clears once a report is attached', async ({
  page,
  request,
}) => {
  const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'Files');
  const api = await asHeadSupervisor(page, request, 'files');
  const { diagnosis } = await inCatalog(api, 'MF');
  const missing = page.getByText('Medical report missing');

  await openStudentFile(page, studentId);
  await expect(missing).toBeVisible();

  await page.goto(`/diagnosis/students/${studentId}`);
  const dialog = await startRecord(page, diagnosis);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(records(page)).toHaveCount(1);
  await expect(tags(page)).toHaveText(['Current', 'Report missing']);

  await attach(page, 'hearing.pdf', 'Audiogram');
  await expect(tags(page)).toHaveText(['Current', 'Report missing']);
  await attach(page, 'report.pdf', 'Report');
  await expect(tags(page)).toHaveText(['Current']);
  await expectNoViolations(page, 'diagnosis page with files');

  await openStudentFile(page, studentId);
  await expect(page.getByRole('link', { name: 'Diagnosis page' })).toBeVisible();
  await expect(missing).toHaveCount(0);
});

test('the student-level facts are kept once, and an administrator reads them', async ({
  page,
  request,
}) => {
  const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'Facts');
  await asHeadSupervisor(page, request, 'facts');
  await page.goto(`/diagnosis/students/${studentId}`);
  const facts = page.locator('app-student-facts-card');
  await facts.getByRole('button', { name: 'Edit' }).click();
  await facts.locator('#facts-noor-category').fill(`Noor ${run}`);
  await facts.locator('#facts-card-number').fill(`DC-${run}`);
  await facts.getByRole('button', { name: 'Save' }).click();
  await expect(facts.getByText(`DC-${run}`)).toBeVisible();

  await page.evaluate(() => localStorage.clear());
  await page.context().clearCookies();
  await signIn(page, AHMED);
  await page.goto(`/students/${studentId}`);
  await page.getByRole('link', { name: 'Diagnosis page' }).click();
  await expect(facts.getByText(`Noor ${run}`)).toBeVisible();
  await expect(facts.getByRole('button')).toHaveCount(0);
  await expect(page.locator('app-medical-diagnoses-card').getByRole('button')).toHaveCount(0);
});

test('a specialist outside the care team is not offered the diagnosis page', async ({
  page,
  request,
}) => {
  const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'Outside');
  await signIn(page, MOHAMED);
  await switchBranch(page, /Riyadh Branch/);
  await page.goto(`/students/${studentId}`);
  // "Refer" is in the same row, so the row is complete when it shows.
  await expect(page.getByRole('button', { name: 'Refer', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Diagnosis page' })).toHaveCount(0);

  await page.goto(`/diagnosis/students/${studentId}`);
  await expect(page.getByRole('alert')).toContainText('This student was not found');
});
