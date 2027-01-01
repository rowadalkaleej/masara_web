import { APIRequestContext, Page } from '@playwright/test';
import {
  AHMED,
  ApiAs,
  SARA,
  applicant,
  asHeadSupervisor,
  code,
  expect,
  expectNoViolations,
  holdRequests,
  newSession,
  openedDialog,
  run,
  signIn,
  switchBranch,
  test,
  uniqueEmail,
} from '../support';

/**
 * Care team (masara_docs#71). A new Head Supervisor sets the team: they may act for a student of any branch. Ahmed, the
 * Organization Administrator, registers the student and the teachers. Sara, the Branch Manager in Riyadh, adds matching
 * staff only. Every name and number here is made up.
 */

const PASSWORD = 'CareTeam#2026-pass';

interface Entry {
  id: string;
  nameEn: string;
}

/** Two specializations of the catalog. */
async function specializations(api: ApiAs): Promise<[Entry, Entry]> {
  const found = await api.get<Entry[]>('/api/v1/catalog/specializations/lookup');
  expect(found.length).toBeGreaterThan(1);
  return [found[0], found[1]];
}

/** A student of Riyadh with a medical diagnosis whose category requires `required`. */
async function studentWhoNeeds(head: ApiAs, ahmed: ApiAs, prefix: string, required: Entry) {
  const studentId = await applicant(ahmed, prefix);
  const { id: parentId } = await head.post<{ id: string }>('/api/v1/catalog/medical-categories', {
    code: code(`${prefix}C`),
    nameAr: `فئة ${prefix} ${run}`,
    nameEn: `Category ${prefix} ${run}`,
    links: { requiredSpecializations: [required.id] },
  });
  const { id: diagnosisId } = await head.post<{ id: string }>('/api/v1/catalog/medical-diagnoses', {
    code: code(`${prefix}D`),
    nameAr: `تشخيص ${prefix} ${run}`,
    nameEn: `Diagnosis ${prefix} ${run}`,
    parentId,
  });
  await head.post(`/api/v1/diagnosis/students/${studentId}/medical-diagnoses`, { diagnosisId });
  return studentId;
}

/** A teacher of Riyadh with this specialization, ready to sign in. */
async function teacher(request: APIRequestContext, ahmed: ApiAs, key: string, held: Entry) {
  const tag = `${key}${run}`;
  const entry = async (segment: string, prefix: string, rest: object = {}) =>
    (
      await ahmed.post<{ id: string }>(`/api/v1/education/${segment}`, {
        code: code(`${prefix}${key}`),
        nameAr: `${prefix} ${tag}`,
        nameEn: `${prefix} ${tag}`,
        ...rest,
      })
    ).id;
  const grade = await entry('grades', 'CG', { parentId: await entry('stages', 'CS') });
  const subject = await entry('subjects', 'CM');
  const name = `Teacher ${tag}`;
  const email = uniqueEmail(`care-${key}`.toLowerCase());
  const { temporaryPassword } = await ahmed.post<{ temporaryPassword: string }>(
    `/api/v1/education/branches/${await ahmed.branchId('RUH')}/teachers`,
    {
      person: { fullName: name, fullNameEn: name, email, preferredLanguage: 'en' },
      specialization: {
        subjectIds: [subject],
        primarySubjectId: subject,
        gradeIds: [grade],
        specializationIds: [held.id],
      },
      otherBranchIds: [],
      sendInvitation: false,
    },
  );
  await ApiAs.replaceTemporaryPassword(request, email, temporaryPassword, PASSWORD);
  return { name, email };
}

const team = (page: Page) => page.locator('app-care-team-card');

/** Opens the list of staff to add and searches it. */
async function search(page: Page, name: string) {
  await team(page).getByRole('button', { name: 'Add a member' }).click();
  const dialog = await openedDialog(page);
  await dialog.locator('#care-team-search').fill(name);
  return dialog;
}

test('a member reads the diagnosis of the student until they leave the care team', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(120_000);
  const ahmed = await ApiAs.signIn(request, AHMED);
  const head = await asHeadSupervisor(page, request, 'careteam');
  const [needed, other] = await specializations(head);
  const studentId = await studentWhoNeeds(head, ahmed, 'CTA', needed);
  const matching = await teacher(request, ahmed, 'M', needed);
  const outside = await teacher(request, ahmed, 'O', other);

  await page.goto(`/diagnosis/students/${studentId}`);
  await expect(team(page).getByText('Not covered', { exact: true })).toBeVisible();

  // While it searches, it offers nobody and the dialog stays as it is.
  const staff = await holdRequests(page, /\/care-team\/candidates\?search=/, 'GET');
  await team(page).getByRole('button', { name: 'Add a member' }).click();
  let dialog = await openedDialog(page);
  const people = dialog.locator('.name');
  await expect(people.first()).toBeVisible();
  const before = await dialog.boundingBox();
  await dialog.locator('#care-team-search').fill(matching.name);
  await expect(dialog.getByRole('status').filter({ hasText: 'Searching' })).toBeVisible();
  await expect(people).toHaveCount(0);
  expect(await dialog.boundingBox()).toEqual(before);
  staff.release();

  await expect(dialog.locator('.matching')).toContainText(matching.name);
  expect(await dialog.boundingBox()).toEqual(before);
  await expectNoViolations(page, 'care team form', 'app-add-care-team-member-dialog');
  await dialog.locator('.matching').getByRole('button', { name: matching.name }).click();
  await expect(team(page).locator('.name', { hasText: matching.name })).toBeVisible();
  await expect(team(page).getByText('Not covered')).toHaveCount(0);

  // Someone who does not match can be added too, and is marked.
  dialog = await search(page, outside.name);
  await dialog.locator('.others').getByRole('button', { name: outside.name }).click();
  const marked = team(page).locator('.member', { hasText: outside.name });
  await expect(marked).toContainText('Outside specialization');
  await expectNoViolations(page, 'diagnosis page with a care team');

  // The member finds the student at once, reads the page and changes nothing.
  const theirs = await newSession(browser);
  await signIn(theirs, matching.email, PASSWORD);
  await theirs.goto('/diagnosis/my-students');
  await theirs.locator(`a[href="/diagnosis/students/${studentId}"]`).click();
  await expect(theirs.getByText(`Diagnosis CTA ${run}`)).toBeVisible();
  await expect(theirs.locator('app-medical-diagnoses-card').getByRole('button')).toHaveCount(0);
  await expect(team(theirs).getByRole('button')).toHaveCount(0);

  await team(page)
    .locator('.member', { hasText: matching.name })
    .getByRole('button', { name: 'Remove' })
    .click();
  await expect(page.getByRole('dialog')).toContainText('at once');
  await page.getByRole('dialog').getByRole('button', { name: 'Remove from the care team' }).click();
  await expect(team(page).getByText(matching.name)).toHaveCount(0);

  await theirs.reload();
  await expect(theirs.getByRole('alert')).toContainText('This student was not found');
  await theirs.goto('/diagnosis/my-students');
  await expect(theirs.getByText('You are not on a care team.')).toBeVisible();
  await theirs.context().close();
});

test('a Branch Manager completes a care team from the home page, with matching staff only', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(120_000);
  const ahmed = await ApiAs.signIn(request, AHMED);
  const setup = await newSession(browser);
  const head = await asHeadSupervisor(setup, request, 'careteam-home');
  await setup.context().close();
  const [needed, other] = await specializations(head);
  const studentId = await studentWhoNeeds(head, ahmed, 'CTB', needed);
  const matching = await teacher(request, ahmed, 'H', needed);
  const outside = await teacher(request, ahmed, 'X', other);

  await signIn(page, SARA);
  await switchBranch(page, /Riyadh Branch/);
  await page.goto('/home');
  const line = page.locator(`app-task-row a[href="/diagnosis/students/${studentId}"]`);
  await expect(line).toBeVisible();
  // The line names the student and no diagnosis.
  await expect(page.getByText(`Diagnosis CTB ${run}`)).toHaveCount(0);
  await line.click();

  let dialog = await search(page, outside.name);
  await expect(dialog.getByText('Nobody with a matching specialization was found.')).toBeVisible();
  await expect(dialog.getByText(outside.name)).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  dialog = await search(page, matching.name);
  await dialog.getByRole('button', { name: matching.name }).click();
  await expect(team(page).locator('.name', { hasText: matching.name })).toBeVisible();
  await expect(team(page).getByRole('button', { name: 'Remove' })).toHaveCount(0);

  await page.goto('/home');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Welcome');
  await expect(page.getByRole('heading', { name: 'Needs my action' })).toBeVisible();
  await expect(line).toHaveCount(0);
});
