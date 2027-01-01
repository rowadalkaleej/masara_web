import { discipline, startDiagnosis } from '../diagnosis/sections-support';
import {
  AHMED,
  ApiAs,
  MOHAMED,
  applicant,
  asHeadSupervisor,
  countTitles,
  expect,
  expectNoViolations,
  newSession,
  signIn,
  switchBranch,
  test,
} from '../support';
import {
  RANGES,
  TEMPLATES,
  approveEligible,
  deactivate,
  draftOf,
  make,
  templateSettings,
} from './iep-support';

/** Far above any student's age and the ranges of the other specs, so that every student's age stays in no range. */
const RANGE_PREFIX = 'E2EIEPR';
const TEMPLATE_PREFIX = 'E2EIEPT';
const [START, MIDDLE, END] = [1100, 1120, 1140];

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
    attributes: templateSettings(6, 'Shown'),
    links,
  });
  const used = await make(head, TEMPLATES, `${TEMPLATE_PREFIX}B`, {
    attributes: templateSettings(9, 'Required'),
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

  await draftOf(head, studentId);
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
  await expect(chosen).toContainText('All ages');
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
  await expect(card(byDefault.nameEn)).toContainText(other.nameEn);
  await expect(start).toBeDisabled();
  await expectNoViolations(page, 'question about the template');

  // Looking at a template answers nothing.
  await card(used.nameEn).getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1, name: used.nameEn })).toBeVisible();
  await expect(page.locator('app-template-page')).toContainText('9 months');
  await expect(page.locator('app-template-page')).toContainText(other.nameEn);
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

  // Each of the two pages has one title while it loads and after that, so it is read once.
  const title = (name: string) => page.locator('main').getByRole('heading', { level: 1, name });
  const read = await countTitles(page);
  await page.getByRole('link', { name: /^Change the age range/ }).click();
  await expect(chosen).toContainText(used.nameEn);
  await expect(title('Age range and template')).toBeFocused();
  expect(await read()).toEqual(['Age range and template']);
  await page.getByRole('link', { name: 'Back to the IEP' }).click();
  await expect(plan).toBeVisible();
  await expect(title('IEP')).toBeFocused();
  expect(await read()).toEqual(['IEP']);

  // A care team member reads the same plan and changes none of what it has.
  await theirs.goto(iepPath);
  const theirPlan = theirs.locator('app-iep-plan');
  await expect(theirPlan.locator('.facts')).toContainText(used.nameEn);
  await expect(theirPlan.getByRole('button', { name: 'Edit' })).toHaveCount(0);
  await expect(theirs.getByRole('link', { name: /^Change the age range/ })).toHaveCount(0);

  await theirs.context().close();
  await deactivate(head, TEMPLATES, TEMPLATE_PREFIX);
  await deactivate(head, RANGES, RANGE_PREFIX);
});
