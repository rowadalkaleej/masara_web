import { discipline, startDiagnosis } from '../diagnosis/sections-support';
import {
  AHMED,
  ApiAs,
  MOHAMED,
  applicant,
  asHeadSupervisor,
  choose,
  expect,
  expectNoViolations,
  newSession,
  openedDialog,
  run,
  signIn,
  switchBranch,
  test,
} from '../support';
import { RANGES, approveEligible, deactivate, draftOf, make } from './iep-support';

/** Above the ranges of the other specs: active ones never overlap. No student's age is in them. */
const RANGE_PREFIX = 'E2EIEOR';
const [START, MIDDLE, END] = [1150, 1160, 1170];

/**
 * The objectives of a Draft IEP (masara_docs#79). Mohamed, a Specialist in Riyadh and on the care team, picks one of several
 * linked objectives and writes one in own words. A new Head Supervisor, who may act for a student of any branch, approves it.
 * Ahmed, the Organization Administrator, registers the student. Every name and number here is made up.
 */
test('a care team member picks among several linked objectives, narrowed by age, opens the other ages, and writes one in own words that a Supervisor approves', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'IepObjectives');
  const head = await asHeadSupervisor(page, request, 'iep-objectives');
  await deactivate(head, RANGES, RANGE_PREFIX);
  const range = await make(head, RANGES, `${RANGE_PREFIX}A`, {
    attributes: { startMonths: START, endMonths: MIDDLE },
  });
  const other = await make(head, RANGES, `${RANGE_PREFIX}B`, {
    attributes: { startMonths: MIDDLE, endMonths: END },
  });

  const { picked, rating, category } = await discipline(head, studentId, 'IO');
  const domains = await head.get<{ id: string; code: string; nameEn: string }[]>(
    '/api/v1/catalog/domains/lookup',
  );
  const domain = domains.find((d) => d.code !== 'ACD')!;
  const goal = await make(head, '/api/v1/catalog/goals', 'E2EIEOG', { parentId: domain.id });
  const objective = (prefix: string, ageRanges: string[]) =>
    make(head, '/api/v1/catalog/objectives', prefix, {
      parentId: goal.id,
      attributes: {
        condition: { ar: 'في الفصل', en: 'In class' },
        criterion: { ar: '8 من 10', en: '8 of 10' },
      },
      links: { skillItems: [rating.id], ageRanges },
    });
  const ofAllAges = await objective('E2EIEOA', []);
  const ofTheRange = await objective('E2EIEOB', [range.id]);
  const ofTheOther = await objective('E2EIEOC', [other.id]);

  const theirs = await newSession(browser);
  await signIn(theirs, MOHAMED);
  await switchBranch(theirs, /Riyadh Branch/);
  await startDiagnosis(page, theirs, studentId);
  await approveEligible(page, theirs, {
    discipline: picked.nameEn,
    item: rating.nameEn,
    category: category.nameEn,
  });
  const iepPath = `/iep/ieps/${await draftOf(head, studentId)}`;

  // The range has no template of its own, so there is no question before the start.
  await page.goto(iepPath);
  await page.getByRole('button', { name: 'Choose an age range' }).click();
  await page.getByRole('button', { name: range.nameEn }).click();
  await expect(page.locator('app-iep-set-up .age')).toContainText(range.nameEn);
  await page.getByRole('button', { name: 'Start the IEP' }).click();
  await expect(page.locator('app-iep-plan')).toBeVisible();

  // Nothing is filled in: the point waits for a pick.
  await theirs.goto(iepPath);
  const plan = theirs.locator('app-iep-plan');
  const point = plan.locator('.uncovered li').filter({ hasText: rating.nameEn });
  await expect(point).toContainText('Pick an objective');
  await expect(plan.locator('app-objective-item')).toHaveCount(0);

  await point.getByRole('button', { name: 'See the objectives' }).click();
  let dialog = theirs.getByRole('dialog');
  const offered = dialog.locator('.offered');
  await expect(offered).toHaveCount(2);
  await expect(offered.filter({ hasText: ofAllAges.nameEn })).toContainText('All ages');
  await expect(offered.filter({ hasText: ofTheRange.nameEn })).toContainText(range.nameEn);
  await expectNoViolations(theirs, 'offer of objectives');

  await dialog.getByRole('switch', { name: 'Show other ages (1)' }).click();
  await expect(offered).toHaveCount(3);
  await expect(offered.filter({ hasText: ofTheOther.nameEn })).toContainText(other.nameEn);
  await dialog.getByLabel('Search in the text').fill(ofTheRange.nameEn);
  await expect(offered).toHaveCount(1);
  await offered.getByRole('button', { name: 'Pick this objective' }).click();
  await expect(theirs.getByRole('dialog')).toHaveCount(0);

  const chosen = plan.locator('app-objective-item').filter({ hasText: ofTheRange.nameEn });
  await expect(chosen).toContainText(rating.nameEn);
  await expect(chosen).toContainText('4 / 10');
  await expect(chosen.getByRole('button', { name: 'Edit' })).toBeVisible();
  await expect(point).toHaveCount(0);

  // Nothing in the catalog fits, so he writes one for a domain.
  const words = `Greets a friend ${run}`;
  await theirs.getByRole('button', { name: 'Write a goal or an objective in own words' }).click();
  dialog = await openedDialog(theirs);
  await choose(dialog.locator('#own-domain'), domain.nameEn, { exact: true });
  await dialog.locator('#performance-en-new').fill(words);
  await dialog.locator('#condition-en-new').fill('In the morning');
  await dialog.locator('#criterion-en-new').fill('Four days of five');
  await expectNoViolations(theirs, 'objective in own words');
  await dialog.getByRole('button', { name: 'Send to the Supervisors' }).click();
  await expect(theirs.getByRole('dialog')).toHaveCount(0);
  const own = plan.locator('app-objective-item').filter({ hasText: words });
  await expect(own).toContainText('Own words, waiting for a Supervisor');
  await expect(own.getByRole('button', { name: 'Approve' })).toHaveCount(0);
  await expectNoViolations(theirs, 'IEP with a Pending objective');

  // The Supervisor approves it, and its wording stays from then on.
  await page.reload();
  const waiting = page.locator('app-objective-item').filter({ hasText: words });
  await waiting.getByRole('button', { name: 'Approve' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(waiting).toContainText('Own words, approved for this IEP');
  await expect(page.locator('app-history-card')).toContainText('Objective in own words approved');
  await expectNoViolations(page, 'IEP with an approved objective');
  await theirs.reload();
  await expect(own).toContainText('Own words, approved for this IEP');
  await expect(own.getByRole('button', { name: 'Edit' })).toBeVisible();
  await expect(own.getByRole('button', { name: 'Change the wording' })).toHaveCount(0);

  await theirs.context().close();
  await deactivate(head, RANGES, RANGE_PREFIX);
});
