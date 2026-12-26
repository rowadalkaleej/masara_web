import { Page } from '@playwright/test';
import {
  AHMED,
  ApiAs,
  MOHAMED,
  applicant,
  asHeadSupervisor,
  expect,
  expectNoViolations,
  newSession,
  signIn,
  switchBranch,
  test,
} from '../support';
import { GUARDIAN_PASSWORD, guardianOf, overflow, signInAsGuardian } from './guardian-support';
import { discipline, item, startDiagnosis } from './sections-support';

/**
 * The guardian's view of the diagnosis (masara_docs#76). A new Head Supervisor, who may act for a student of any branch,
 * chooses the parent items, approves, hides and shows. Mohamed, a Specialist in Riyadh, fills and signs the only section.
 * Ahmed, the Organization Administrator, registers the student and links a new guardian, who works on a phone. Every name
 * and number here is made up.
 */

const PHONE = { width: 360, height: 740 };
const questions = (page: Page) => page.locator('app-my-questions-card');
const guardianView = (page: Page) => page.locator('app-guardian-view-card');

/** Shows a hidden part again: it first says that the guardian is notified. */
async function showAgain(page: Page, part: ReturnType<Page['locator']>): Promise<void> {
  await part.getByRole('button', { name: 'Show to the guardian' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('is notified');
  await dialog.getByRole('button', { name: 'Show to the guardian' }).click();
  await expect(part.getByRole('button', { name: 'Hide from the guardian' })).toBeVisible();
}

test('a guardian answers the parent items, and sees the diagnosis once it is approved and not hidden', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const ahmed = await ApiAs.signIn(request, AHMED);
  const studentId = await applicant(ahmed, 'View');
  const father = await guardianOf(request, ahmed, studentId, 'view', 71);
  const head = await asHeadSupervisor(page, request, 'view');
  const { picked, rating, quantity, category } = await discipline(head, studentId, 'GV');
  const specialist = await newSession(browser);
  await signIn(specialist, MOHAMED);
  await switchBranch(specialist, /Riyadh Branch/);
  await startDiagnosis(page, specialist, studentId);
  const diagnosisPath = new URL(page.url()).pathname;
  const childPath = `/my-children/${studentId}`;
  const theirPath = `${childPath}/diagnosis/${diagnosisPath.split('/').at(-1)}`;

  await page.getByRole('button', { name: 'Pick a section' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.locator('#section-discipline').click();
  await page.getByRole('option', { name: picked.nameEn }).click();
  await dialog.locator('#section-staff-search').fill('Mohamed');
  await dialog.getByRole('button', { name: /Mohamed/ }).click();
  const section = page.locator('app-sections-card .section');
  await expect(section).toContainText('0 / 2');
  const sectionPath = (await section.getByRole('link').getAttribute('href'))!;

  // Off by default: the guardian is asked nothing.
  const theirs = await newSession(browser);
  await theirs.setViewportSize(PHONE);
  await signInAsGuardian(theirs, father);
  await theirs.goto('/home');
  await expect(theirs.getByRole('heading', { name: 'My children' })).toBeVisible();
  await expect(theirs.getByText('Asked of you')).toHaveCount(0);

  const parentItems = page.locator('app-parent-items-card');
  await expect(parentItems).toContainText('Off: the guardian is asked nothing.');
  await parentItems.getByRole('button', { name: 'Choose the parent items' }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('checkbox')).toHaveCount(2);
  await dialog.getByRole('checkbox', { name: rating.nameEn }).check();
  await expectNoViolations(page, 'choose parent items', 'app-choose-parent-items-dialog');
  await dialog.getByRole('button', { name: 'Ask the guardian' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(parentItems.locator('.item')).toHaveCount(1);
  await expect(parentItems.locator('.item')).toContainText('The guardian has not answered.');

  // The home page leads to the questions and names no diagnosis.
  await theirs.reload();
  await expect(theirs.getByRole('main')).not.toContainText(/diagnos/i);
  await theirs.getByRole('link', { name: /Asked of you/ }).click();
  await expect(theirs).toHaveURL(`${childPath}#questions`);
  await expect(questions(theirs)).toContainText('until the school finishes');
  await expect(questions(theirs).locator('.question')).toHaveCount(1);
  await expect(questions(theirs)).toContainText(rating.nameEn);
  await expect(questions(theirs)).not.toContainText(quantity.nameEn);
  await questions(theirs).getByRole('radio', { name: '6', exact: true }).check();
  await expectNoViolations(theirs, 'questions of the school', 'app-my-questions-card');
  await questions(theirs).getByRole('button', { name: 'Save' }).click();
  await expect(theirs.getByText('Your answers are saved.')).toBeVisible();
  expect(await overflow(theirs)).toBe(0);
  await theirs.goto('/home');
  await expect(theirs.getByRole('heading', { name: 'My children' })).toBeVisible();
  await expect(theirs.getByText('Asked of you')).toHaveCount(0);

  // Who answers still sees nothing of the diagnosis before it is approved.
  await theirs.goto(`${childPath}/diagnosis`);
  await expect(theirs.getByText('There is no educational diagnosis to show.')).toBeVisible();
  await theirs.goto(theirPath);
  await expect(theirs.getByRole('alert')).toContainText('you cannot see it');

  // The staff see the answer beside their own, and it changes nothing: the 4 is the weak point.
  await specialist.goto(sectionPath);
  const answer = item(specialist, rating.nameEn).locator('app-parent-answer');
  await expect(answer).toContainText('6');
  await expect(answer).toContainText('For information only');
  await item(specialist, rating.nameEn).getByRole('radio', { name: '4', exact: true }).check();
  await item(specialist, quantity.nameEn).getByRole('spinbutton').fill('20');
  await specialist.getByRole('button', { name: 'Sign', exact: true }).click();
  dialog = specialist.getByRole('dialog');
  await expect(dialog.locator('.weak-point')).toHaveCount(1);
  await dialog.getByRole('radio', { name: 'Add to IEP' }).check();
  await dialog.getByLabel('Priority').fill('1');
  await dialog.getByRole('button', { name: 'Sign', exact: true }).click();
  await expect(specialist.getByText('Signed by')).toBeVisible();

  await page.goto(`${diagnosisPath}/review`);
  await page.locator('#approval-category').fill(category.nameEn);
  await page.getByRole('option', { name: category.nameEn }).click();
  await page.getByRole('radio', { name: 'Eligible', exact: true }).check();
  await page.getByRole('button', { name: 'Approve the educational diagnosis' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Approve the educational diagnosis' })
    .click();
  await expect(page).toHaveURL(diagnosisPath);

  // Approved: the guardian reads it in plain words, and is asked nothing any more.
  await theirs.goto(childPath);
  await theirs.getByRole('link', { name: 'Open the diagnosis page' }).click();
  await expect(theirs).toHaveURL(`${childPath}/diagnosis`);
  await expectNoViolations(theirs, "a guardian's diagnosis page");
  await theirs.getByRole('link', { name: 'First diagnosis' }).click();
  await expect(theirs).toHaveURL(theirPath);
  await expect(theirs.locator('.result')).toContainText(category.nameEn);
  await expect(theirs.locator('.result')).toContainText('Your child is eligible');
  await expect(theirs.locator('.weak-points')).toContainText(rating.nameEn);
  await expect(theirs.locator('.weak-points')).toContainText('4 out of 10');
  await expect(theirs.locator('.other-skills')).toContainText(quantity.nameEn);
  await expect(theirs.getByRole('main')).not.toContainText('Mohamed');
  await expectNoViolations(theirs, "a guardian's approved diagnosis");
  expect(await overflow(theirs)).toBe(0);
  await theirs.goto(childPath);
  await expect(theirs.locator('app-my-diagnosis-link-card')).toBeVisible();
  await expect(questions(theirs).getByRole('heading')).toHaveCount(0);

  // Hidden, it is gone for the guardian and marked for the staff, who still read it.
  await guardianView(page).getByRole('button', { name: 'Hide from the guardian' }).click();
  await expect(guardianView(page)).toContainText('Hidden from the guardian, with its sections');
  await theirs.goto(theirPath);
  await expect(theirs.getByRole('alert')).toContainText('you cannot see it');
  await specialist.goto(diagnosisPath);
  await expect(guardianView(specialist)).toContainText('Hidden from the guardian');
  await expect(guardianView(specialist).getByRole('button')).toHaveCount(0);
  await expect(specialist.locator('app-diagnosis-result-card')).toContainText(category.nameEn);
  await showAgain(page, guardianView(page));

  // The section alone can be hidden too.
  await section.getByRole('button', { name: 'Hide from the guardian' }).click();
  await expect(section).toContainText('Hidden from the guardian');
  await theirs.reload();
  await expect(theirs.locator('.result')).toContainText(category.nameEn);
  await expect(theirs.locator('app-my-section-card')).toHaveCount(0);
  // The messages of the last three clicks come one after the other, 4 seconds each. One that fades has too little contrast.
  await expect(page.locator('mat-snack-bar-container')).toHaveCount(0, { timeout: 20_000 });
  await expectNoViolations(page, 'approved diagnosis with a hidden section');
  await specialist.context().close();
  await theirs.context().close();
});

test('a Supervisor hides a file or a whole medical diagnosis from the guardian, and shows it again', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(120_000);
  const ahmed = await ApiAs.signIn(request, AHMED);
  const studentId = await applicant(ahmed, 'Hide');
  const otherId = await applicant(ahmed, 'Not theirs');
  const father = await guardianOf(request, ahmed, studentId, 'hide', 81);
  const head = await asHeadSupervisor(page, request, 'hide');
  await discipline(head, studentId, 'GH');
  await page.goto(`/diagnosis/students/${studentId}`);
  const record = page.locator('app-medical-diagnosis-record');
  await record.getByRole('button', { name: 'Attach a file' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#attach-file').setInputFiles({
    name: 'report.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
  });
  await dialog.locator('#attach-kind').click();
  await page.getByRole('option', { name: 'Report', exact: true }).click();
  await dialog.getByRole('button', { name: 'Attach a file' }).click();
  await expect(dialog).toHaveCount(0);

  const theirs = await newSession(browser);
  await theirs.setViewportSize(PHONE);
  await signInAsGuardian(theirs, father);
  const theirPage = `/my-children/${studentId}/diagnosis`;
  await theirs.goto(theirPage);
  const file = theirs.getByRole('button', { name: 'Download report.pdf' });
  const [answered, download] = await Promise.all([
    theirs.waitForResponse((r) => r.url().includes('/medical-files/')),
    theirs.waitForEvent('download'),
    file.click(),
  ]);
  expect(download.suggestedFilename()).toBe('report.pdf');
  const fileUrl = new URL(answered.url()).pathname;
  expect(await overflow(theirs)).toBe(0);

  const attached = record.locator('app-medical-files');
  await attached.getByRole('button', { name: 'Hide from the guardian' }).click();
  await expect(attached).toContainText('Hidden from the guardian');
  await theirs.reload();
  await expect(theirs.locator('.record')).toHaveCount(1);
  await expect(file).toHaveCount(0);
  const guardian = await request.post('/api/v1/identity/auth/login', {
    data: { email: father.email, password: GUARDIAN_PASSWORD },
  });
  const { accessToken } = (await guardian.json()) as { accessToken: string };
  const refused = await request.get(fileUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  expect(refused.status()).toBe(404);
  await showAgain(page, attached);
  await theirs.reload();
  await expect(file).toBeVisible();

  const whole = record.locator('.head').first();
  await whole.getByRole('button', { name: 'Hide from the guardian' }).click();
  await expect(whole).toContainText('Hidden from the guardian, with its files');
  await expectNoViolations(page, 'diagnosis page with a hidden medical diagnosis');
  await theirs.reload();
  await expect(theirs.getByText('There is no medical diagnosis to show.')).toBeVisible();
  await showAgain(page, whole);
  await theirs.reload();
  await expect(theirs.locator('.record')).toHaveCount(1);

  // Another student is not theirs to see.
  await theirs.goto(`/my-children/${otherId}/diagnosis`);
  await expect(theirs.getByRole('alert')).toContainText('you cannot see it');
  await theirs.context().close();
});
