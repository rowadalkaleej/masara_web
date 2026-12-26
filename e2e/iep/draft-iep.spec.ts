import { Page } from '@playwright/test';
import { discipline, item, startDiagnosis } from '../diagnosis/sections-support';
import {
  AHMED,
  ApiAs,
  MOHAMED,
  applicant,
  asHeadSupervisor,
  choose,
  code,
  expect,
  expectNoViolations,
  newSession,
  signIn,
  switchBranch,
  test,
} from '../support';

const RANGES = '/api/v1/catalog/age-ranges';
const TEMPLATES = '/api/v1/catalog/iep-templates';
/** Far above any student's age and the ranges of the other specs, so that every student's age stays in no range. */
const RANGE_PREFIX = 'E2EIEPR';
const TEMPLATE_PREFIX = 'E2EIEPT';
const [START, MIDDLE, END] = [1100, 1120, 1140];

/** Active ranges never overlap, so those of an earlier run make room. Its templates go too. */
async function deactivate(api: ApiAs, segment: string, prefix: string) {
  const { items } = await api.get<{ items: { id: string }[] }>(
    `${segment}?status=active&search=${prefix}&page=1&pageSize=100`,
  );
  for (const { id } of items) await api.send('post', `${segment}/${id}/deactivate`, null);
}

async function make(api: ApiAs, segment: string, prefix: string, rest: object) {
  const entry = code(prefix);
  const nameEn = `N ${entry}`;
  const { id } = await api.post<{ id: string }>(segment, {
    code: entry,
    nameAr: `ع ${entry}`,
    nameEn,
    ...rest,
  });
  return { id, nameEn };
}

const settings = (months: number, familyRole: string) => ({
  length: 'Months',
  lengthMonths: months,
  noticeDays: 14,
  graceDays: 7,
  behaviourPlan: 'Hidden',
  transitionPlan: 'Hidden',
  familyRole,
  consultation: 'Hidden',
  masteryRule: { sessions: 3, consecutive: true },
  guardianSees: ['Progress'],
  whenToUse: { ar: `خطة مدتها ${months}`, en: `For an IEP of ${months} months` },
});

/** Mohamed fills and signs the only section, and the Supervisor approves the diagnosis as Eligible. */
async function approveEligible(
  supervisor: Page,
  specialist: Page,
  names: { discipline: string; item: string; category: string },
) {
  const diagnosisPath = new URL(supervisor.url()).pathname;
  await supervisor.getByRole('button', { name: 'Pick a section' }).click();
  let dialog = supervisor.getByRole('dialog');
  await choose(dialog.locator('#section-discipline'), names.discipline);
  await dialog.locator('#section-staff-search').fill('Mohamed');
  await dialog.getByRole('button', { name: /Mohamed/ }).click();
  const section = supervisor.locator('app-sections-card .section');
  await expect(section).toHaveCount(1);
  await specialist.goto((await section.getByRole('link').getAttribute('href'))!);

  await item(specialist, names.item).getByRole('radio', { name: '4', exact: true }).check();
  await specialist.getByRole('button', { name: 'Sign', exact: true }).click();
  dialog = specialist.getByRole('dialog');
  const weak = dialog.locator('.weak-point');
  await expect(weak).toHaveCount(1);
  await weak.getByRole('radio', { name: 'Add to IEP' }).check();
  await weak.getByLabel('Priority').fill('1');
  await dialog.getByRole('button', { name: 'Sign', exact: true }).click();
  await expect(specialist.getByText('Signed by')).toBeVisible();

  await supervisor.goto(`${diagnosisPath}/review`);
  await supervisor.locator('#approval-category').fill(names.category);
  await supervisor.getByRole('option', { name: names.category }).click();
  await supervisor.getByRole('radio', { name: 'Eligible', exact: true }).check();
  await supervisor.getByRole('button', { name: 'Approve the educational diagnosis' }).click();
  await supervisor
    .getByRole('dialog')
    .getByRole('button', { name: 'Approve the educational diagnosis' })
    .click();
  await expect(supervisor.locator('app-educational-state')).toHaveText('Approved');
}

/**
 * The first screen of a Draft IEP (masara_docs#78). A new Head Supervisor, who may act for a student of any branch, approves
 * the diagnosis and sets the IEP up. Mohamed, a Specialist in Riyadh, fills the section and then reads the IEP as a care
 * team member. Ahmed, the Organization Administrator, registers the student. Every name and number here is made up.
 */
test('a Supervisor opens a new Draft IEP, changes the age range, opens a template from its card, uses it, and starts', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'DraftIep');
  const head = await asHeadSupervisor(page, request, 'draft-iep');
  await deactivate(head, RANGES, RANGE_PREFIX);
  await deactivate(head, TEMPLATES, TEMPLATE_PREFIX);
  // The first range has no template, so its IEPs start on the standard one. The second has two, the first its default.
  const plain = await make(head, RANGES, `${RANGE_PREFIX}A`, {
    attributes: { startMonths: START, endMonths: MIDDLE },
  });
  const other = await make(head, RANGES, `${RANGE_PREFIX}B`, {
    attributes: { startMonths: MIDDLE, endMonths: END },
  });
  const links = { ageRanges: [other.id] };
  const byDefault = await make(head, TEMPLATES, `${TEMPLATE_PREFIX}A`, {
    attributes: settings(6, 'Shown'),
    links,
  });
  const used = await make(head, TEMPLATES, `${TEMPLATE_PREFIX}B`, {
    attributes: settings(9, 'Required'),
    links,
  });

  const { picked, rating, category } = await discipline(head, studentId, 'IE');
  const theirs = await newSession(browser);
  await signIn(theirs, MOHAMED);
  await switchBranch(theirs, /Riyadh Branch/);
  await startDiagnosis(page, theirs, studentId);
  await approveEligible(page, theirs, {
    discipline: picked.nameEn,
    item: rating.nameEn,
    category: category.nameEn,
  });

  // The system makes the Draft a moment after the approval.
  await expect
    .poll(
      async () => (await head.get<unknown[]>(`/api/v1/iep/students/${studentId}/ieps`)).length,
      { timeout: 60_000 },
    )
    .toBe(1);
  await page.goto(`/diagnosis/students/${studentId}`);
  await page.getByRole('link', { name: 'IEPs', exact: true }).click();
  await expect(page).toHaveURL(`/iep/students/${studentId}`);
  await expect(page.locator('app-iep-status')).toHaveText('Draft');
  await page.getByRole('link', { name: /^IEP of/ }).click();
  await expect(page).toHaveURL(/\/iep\/ieps\/[^/]+$/);
  const iepPath = new URL(page.url()).pathname;

  // It opens on the first screen: the age is in no range, and the standard template is chosen.
  const age = page.locator('app-iep-set-up .age');
  const card = (name: string) => page.locator('app-template-card').filter({ hasText: name });
  const chosen = page.locator('app-template-card', { hasText: 'Chosen for this IEP' });
  const question = page.getByRole('group', { name: 'Switch the template too?' });
  const start = page.getByRole('button', { name: 'Start the IEP' });
  await expect(age).toContainText('No age range for this age');
  await expect(chosen).toContainText('Standard template');
  await expect(start).toBeEnabled();
  await expectNoViolations(page, 'first screen of a Draft IEP');

  // A range whose IEPs start on the same template: nothing to ask.
  await page.getByRole('button', { name: 'Choose an age range' }).click();
  await page.getByRole('button', { name: plain.nameEn }).click();
  await expect(age).toContainText(plain.nameEn);
  await expect(age).toContainText('Chosen by a Supervisor');
  await expect(start).toBeEnabled();
  await expect(question).toHaveCount(0);

  // A range with another template: the current one stays chosen, and the start waits for the answer.
  await page.getByRole('button', { name: 'Change the age range' }).click();
  await page.getByRole('button', { name: other.nameEn }).click();
  await expect(question).toContainText(byDefault.nameEn);
  await expect(chosen).toContainText('Standard template');
  await expect(card(byDefault.nameEn)).toContainText('Default for this age range');
  await expect(start).toBeDisabled();
  await expectNoViolations(page, 'question about the template');

  // Looking at a template answers nothing.
  await card(used.nameEn).getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1, name: used.nameEn })).toBeVisible();
  await expect(page.locator('app-template-page')).toContainText('9 months');
  await expect(page.locator('app-template-page')).toContainText('Required before activation');
  await expectNoViolations(page, 'page of a template');
  await page.goBack();
  await expect(question).toBeVisible();
  await expect(start).toBeDisabled();

  await card(used.nameEn).getByRole('link').click();
  await page.getByRole('button', { name: 'Use this template for the IEP' }).click();
  await expect(chosen).toContainText(used.nameEn);
  await expect(question).toHaveCount(0);
  await expect(start).toBeEnabled();

  await start.click();
  const plan = page.locator('app-iep-plan');
  await expect(plan).toBeVisible();
  await expect(page).toHaveURL(iepPath);
  await expect(plan.locator('.facts')).toContainText('Activate by');
  await expect(plan.locator('.facts')).toContainText(other.nameEn);
  await expect(plan.locator('.facts')).toContainText(used.nameEn);
  await expect(plan.locator('app-settings-card')).toContainText('9 months');
  await expect(plan.locator('app-goals-card').last()).toContainText(rating.nameEn);
  const history = plan.locator('app-history-card');
  for (const kind of ['Age range chosen', 'Template switched', 'IEP started']) {
    await expect(history).toContainText(kind);
  }
  await expectNoViolations(page, 'a started Draft IEP');

  // The start is once: the IEP opens on the plan from now on.
  await page.reload();
  await expect(plan).toBeVisible();

  // A care team member reads the same plan and changes nothing.
  await theirs.goto(iepPath);
  const read = theirs.locator('app-iep-plan');
  await expect(read.locator('.facts')).toContainText(used.nameEn);
  await expect(read.getByRole('button', { name: 'Edit' })).toHaveCount(0);
  await expect(theirs.getByRole('link', { name: /^Change the age range/ })).toHaveCount(0);

  await theirs.context().close();
  await deactivate(head, TEMPLATES, TEMPLATE_PREFIX);
  await deactivate(head, RANGES, RANGE_PREFIX);
});
