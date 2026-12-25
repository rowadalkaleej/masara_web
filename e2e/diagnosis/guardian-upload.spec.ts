import { APIRequestContext, Page } from '@playwright/test';
import {
  AHMED,
  ApiAs,
  applicant,
  asHeadSupervisor,
  code,
  expect,
  expectNoViolations,
  newSession,
  run,
  signIn,
  test,
} from '../support';

/**
 * A guardian uploads a report (masara_docs#69). Ahmed, the Organization Administrator, registers the students and links
 * a new guardian to one of them. A new Head Supervisor accepts what the guardian sends: they may act for a student of
 * any branch. The guardian works on a phone. Every name and number here is made up.
 */

const PASSWORD = 'Guardian#2026-pass';

/** Ten digits of this run, so ID numbers and phones stay unique against the same database. */
function digits(offset: number): string {
  return String((Date.now() + offset) % 1_000_000_000).padStart(9, '0');
}

interface Guardian {
  email: string;
  phone: string;
}

/** The student's father, ready to sign in. `key` is used once in a run. */
async function guardianOf(
  request: APIRequestContext,
  ahmed: ApiAs,
  studentId: string,
  key: string,
  offset: number,
): Promise<Guardian> {
  const phone = `05${digits(offset).slice(1)}`;
  const email = `${key}.${run}@parents.test`;
  const { userId } = await ahmed.post<{ userId: string }>(`/api/v1/students/${studentId}/parents`, {
    parent: {
      email,
      phone,
      gender: 'Male',
      nationalId: `1${digits(offset + 1)}`,
      person: {
        firstNameAr: 'خالد',
        fatherNameAr: 'محمد',
        familyNameAr: `التقارير ${run}`,
        idType: 'NationalId',
      },
    },
    link: { relation: 'Father', hasAccess: true },
  });
  const { temporaryPassword } = await ahmed.post<{ temporaryPassword: string }>(
    `/api/v1/identity/users/${userId}/reset-password`,
    { sendLink: false },
  );
  await ApiAs.replaceTemporaryPassword(request, email, temporaryPassword, PASSWORD);
  return { email, phone };
}

async function signInAsGuardian(page: Page, { phone }: Guardian): Promise<void> {
  await page.goto('/auth/sign-in');
  await page.getByRole('radio', { name: 'Parents' }).click();
  await page.locator('#phone').fill(phone);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('button[type=submit]').click();
  await expect(page).not.toHaveURL(/\/auth\/sign-in/);
}

/** A medical diagnosis of the catalog, in a category of its own. */
async function inCatalog(head: ApiAs, prefix: string): Promise<{ id: string; name: string }> {
  const { id: parentId } = await head.post<{ id: string }>('/api/v1/catalog/medical-categories', {
    code: code(`${prefix}C`),
    nameAr: `فئة ${prefix} ${run}`,
    nameEn: `Category ${prefix} ${run}`,
  });
  const name = `Diagnosis ${prefix} ${run}`;
  const { id } = await head.post<{ id: string }>('/api/v1/catalog/medical-diagnoses', {
    code: code(`${prefix}D`),
    nameAr: `تشخيص ${prefix} ${run}`,
    nameEn: name,
    parentId,
  });
  return { id, name };
}

const sent = (page: Page) => page.locator('app-my-uploads-card');
const waiting = (page: Page) => page.locator('app-waiting-uploads-card');
const records = (page: Page) => page.locator('app-medical-diagnosis-record');

async function send(page: Page, name: string): Promise<void> {
  await sent(page)
    .locator('#my-upload-file')
    .setInputFiles({
      name,
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
    });
  await sent(page).getByRole('button', { name: 'Send to the school' }).click();
  await expect(sent(page).locator('li', { hasText: name })).toContainText('Waiting for the school');
}

test("a guardian's report waits until it is accepted, on a record on file or on a new one", async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(120_000);
  const ahmed = await ApiAs.signIn(request, AHMED);
  const studentId = await applicant(ahmed, 'Upload');
  const father = await guardianOf(request, ahmed, studentId, 'upload', 41);
  const head = await asHeadSupervisor(page, request, 'upload');
  const onFile = await inCatalog(head, 'GA');
  const added = await inCatalog(head, 'GB');
  await head.post(`/api/v1/diagnosis/students/${studentId}/medical-diagnoses`, {
    diagnosisId: onFile.id,
  });

  // Nothing waits yet, so the page says nothing about uploads.
  const asked = page.waitForResponse((r) => r.url().endsWith(`/${studentId}/report-uploads`));
  await page.goto(`/diagnosis/students/${studentId}`);
  expect((await asked).ok()).toBeTruthy();
  await expect(records(page)).toHaveCount(1);
  await expect(waiting(page).getByRole('heading')).toHaveCount(0);

  const theirs = await newSession(browser);
  await theirs.setViewportSize({ width: 360, height: 740 });
  await signInAsGuardian(theirs, father);
  await theirs.goto(`/my-children/${studentId}`);
  await expect(sent(theirs)).toContainText('The school checks the file first.');

  await sent(theirs)
    .locator('#my-upload-file')
    .setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
  await expect(sent(theirs)).toContainText('Choose a PDF, JPG or PNG file.');

  await send(theirs, 'clinic.pdf');
  await send(theirs, 'hospital.pdf');
  await expectNoViolations(theirs, 'my child with uploads', 'app-my-uploads-card');
  const overflow = await theirs.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);

  // Both wait, the oldest first, and neither is on the record.
  await page.reload();
  await expect(waiting(page).locator('li')).toHaveCount(2);
  await expect(waiting(page).locator('li').first()).toContainText('clinic.pdf');
  await expect(records(page).locator('app-tag')).toHaveText(['Current', 'Report missing']);
  await expect(records(page).getByText('clinic.pdf')).toHaveCount(0);
  const download = page.waitForEvent('download');
  await waiting(page).getByRole('button', { name: 'Download clinic.pdf' }).click();
  expect((await download).suggestedFilename()).toBe('clinic.pdf');
  await expectNoViolations(page, 'diagnosis page with waiting uploads');

  // The first one goes to the record on file.
  await waiting(page).getByRole('button', { name: 'Accept clinic.pdf' }).click();
  let dialog = page.getByRole('dialog');
  await expect(dialog.locator('#accept-kind')).toContainText('Report');
  await dialog.getByRole('radio', { name: onFile.name }).check();
  await dialog.getByRole('button', { name: 'Accept' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(records(page).locator('app-tag')).toHaveText(['Current']);
  await expect(records(page).first()).toContainText('From the guardian');
  await expect(records(page).first()).toContainText('Accepted by');
  await expect(waiting(page).locator('li')).toHaveCount(1);

  // The second one goes to a new record.
  await waiting(page).getByRole('button', { name: 'Accept hospital.pdf' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'A new medical diagnosis' }).check();
  await dialog.locator('#medical-diagnosis').fill(added.name);
  await page.getByRole('option', { name: added.name }).click();
  await expectNoViolations(page, 'accept an upload', 'app-accept-upload-dialog');
  await dialog.getByRole('button', { name: 'Accept' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(records(page).locator('h3')).toHaveText([added.name, onFile.name]);
  await expect(records(page).first()).toContainText('hospital.pdf');
  await expect(waiting(page).getByRole('heading')).toHaveCount(0);

  await theirs.reload();
  await expect(sent(theirs).locator('li')).toHaveCount(2);
  for (const name of ['clinic.pdf', 'hospital.pdf']) {
    await expect(sent(theirs).locator('li', { hasText: name })).toContainText('Accepted on');
  }
  await theirs.context().close();
});

test('a guardian cannot send a report for a student who is not their child', async ({
  page,
  request,
}) => {
  const ahmed = await ApiAs.signIn(request, AHMED);
  const childId = await applicant(ahmed, 'Own');
  const otherId = await applicant(ahmed, 'Other');
  const father = await guardianOf(request, ahmed, childId, 'own', 51);
  await signInAsGuardian(page, father);
  await page.goto(`/my-children/${childId}`);
  await expect(sent(page)).toContainText('Send a medical report');
  await page.goto(`/my-children/${otherId}`);
  await expect(page.getByRole('main').getByRole('link', { name: 'My children' })).toBeVisible();
  await expect(sent(page)).toHaveCount(0);

  const token = await request.post('/api/v1/identity/auth/login', {
    data: { email: father.email, password: PASSWORD },
  });
  const { accessToken } = (await token.json()) as { accessToken: string };
  const refused = await request.post(`/api/v1/diagnosis/my-children/${otherId}/report-uploads`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    multipart: {
      file: {
        name: 'report.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
      },
    },
  });
  expect(refused.status()).toBe(404);
});

test('an administrator reads the diagnosis page and is told nothing of a waiting upload', async ({
  page,
  request,
}) => {
  const ahmed = await ApiAs.signIn(request, AHMED);
  const studentId = await applicant(ahmed, 'Unseen');
  const father = await guardianOf(request, ahmed, studentId, 'unseen', 61);
  await signInAsGuardian(page, father);
  await page.goto(`/my-children/${studentId}`);
  await send(page, 'clinic.pdf');

  await page.evaluate(() => localStorage.clear());
  await page.context().clearCookies();
  await signIn(page, AHMED);
  await page.goto(`/diagnosis/students/${studentId}`);
  await expect(page.getByText('No medical diagnosis on file.')).toBeVisible();
  await expect(waiting(page)).toHaveCount(0);
  await expect(page.getByText('clinic.pdf')).toHaveCount(0);
});
