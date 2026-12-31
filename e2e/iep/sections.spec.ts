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
  fillDate,
  newSession,
  signIn,
  switchBranch,
  test,
} from '../support';
import { approveEligible, draftOf, make } from './iep-support';

/**
 * The optional sections of a Draft IEP (masara_docs#81), but for the consultation, which starts with an Active IEP. A new Head
 * Supervisor, who may act for a student of any branch, writes them. Mohamed, a Specialist in Riyadh and on the care team,
 * reads them. Ahmed, the Organization Administrator, registers the student and adds a teaching strategy. Every name and
 * number here is made up.
 */
test('a Supervisor adds a behaviour plan linked to a Quantity objective, a transition plan with an action and the family role, and a specialist reads them', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const ahmed = await ApiAs.signIn(request, AHMED);
  const studentId = await applicant(ahmed, 'IepSections');
  const head = await asHeadSupervisor(page, request, 'iep-sections');

  const { picked, rating, category } = await discipline(head, studentId, 'IB');
  const strategy = await make(ahmed, '/api/v1/catalog/teaching-strategies', 'E2EIEBS', {});
  const domains = await head.get<{ id: string; code: string }[]>('/api/v1/catalog/domains/lookup');
  const goal = await make(head, '/api/v1/catalog/goals', 'E2EIEBG', {
    parentId: domains.find((d) => d.code !== 'ACD')!.id,
  });
  // The only one linked to the skill item, so the Draft has it, and the catalog says what the family can do.
  const objective = await make(head, '/api/v1/catalog/objectives', 'E2EIEBO', {
    parentId: goal.id,
    attributes: {
      condition: { ar: 'في الفصل', en: 'In class' },
      criterion: { ar: '8 من 10', en: '8 of 10' },
      suggestedFamilyActivity: { ar: 'الجلوس على مائدة العشاء', en: 'Sit at the dinner table' },
    },
    links: { skillItems: [rating.id] },
  });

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

  await page.goto(iepPath);
  await page.getByRole('button', { name: 'Start the IEP' }).click();
  const plan = page.locator('app-iep-plan');
  await expect(plan).toBeVisible();
  const sections = plan.locator('app-optional-sections');
  await expect(sections.locator('app-section-card')).toHaveCount(0);

  // A behaviour is measured by a quantity, so the objective becomes one.
  const item = plan.locator('app-objective-item').filter({ hasText: objective.nameEn });
  await item.getByRole('button', { name: 'Edit' }).click();
  await choose(item.locator('[id^="type-"][role="combobox"]'), 'Quantity', { exact: true });
  await item.locator('input[id^="target-"]').fill('15');
  await item.locator('input[id^="unitAr-"]').fill('دقائق');
  await item.locator('input[id^="unitEn-"]').fill('minutes');
  await choose(item.locator('[id^="direction-"][role="combobox"]'), 'higher is better');
  await item.getByRole('button', { name: 'Save' }).click();
  await expect(item.locator('form')).toHaveCount(0);

  // The behaviour plan.
  await sections.getByRole('button', { name: 'Add a behaviour plan' }).click();
  const behaviours = sections.locator('app-behaviour-plan-card');
  await expect(behaviours.getByRole('button', { name: 'Hide this section' })).toBeVisible();
  await behaviours.getByRole('button', { name: 'Add a behaviour' }).click();
  await behaviours.locator('#behaviour-new').fill('Leaves his seat');
  await choose(behaviours.locator('#likely-reason-new'), 'To avoid or stop something');
  await choose(behaviours.locator('#behaviour-responsible-new'), /Mohamed/);
  await behaviours.locator('#strategies-new').fill(strategy.nameEn);
  await page.getByRole('option', { name: strategy.nameEn }).click();
  await behaviours.locator('#replacement-new').fill('Asks for a break');
  await behaviours.locator('#what-to-do-new').fill('Offer the break card');
  await choose(behaviours.locator('#behaviour-objective-new'), objective.nameEn);
  await expectNoViolations(page, 'form of a target behaviour');

  // The API does not answer at first. The focus stays on the button, so that the next press sends again.
  const save = behaviours.getByRole('button', { name: 'Save' });
  const saving = '**/behaviour-plan';
  let refuse!: () => void;
  const isRefused = new Promise<void>((resolve) => (refuse = resolve));
  await page.route(saving, async (route) => {
    await isRefused;
    await route.fulfill({ status: 503 });
  });
  await save.focus();
  await page.keyboard.press('Enter');
  await expect(save).toHaveAttribute('aria-disabled', 'true');
  await expect(save).toBeFocused();
  refuse();
  await expect(save).not.toHaveAttribute('aria-disabled', 'true');
  await expect(save).toBeFocused();
  await page.unroute(saving);
  await page.keyboard.press('Enter');
  const behaviour = behaviours.locator('app-section-entry');
  await expect(behaviour).toContainText('Leaves his seat');
  await expect(behaviour).toContainText(strategy.nameEn);
  await expect(behaviour).toContainText(objective.nameEn);
  // Somebody wrote in it, so it stays.
  await expect(behaviours.getByRole('button', { name: 'Hide this section' })).toHaveCount(0);

  // The transition plan, with an action that is late until it is ticked.
  await sections.getByRole('button', { name: 'Add a transition plan' }).click();
  const transition = sections.locator('app-transition-plan-card');
  await transition.getByRole('button', { name: 'Start the plan' }).click();
  await choose(transition.locator('#transition-type'), 'Next stage');
  await fillDate(transition.locator('#transition-date'), '2099-09-01');
  await transition.getByRole('button', { name: 'Save' }).click();
  await expect(transition).toContainText('Next stage');
  await transition.getByRole('button', { name: 'Add an action' }).click();
  await transition.locator('#action-new').fill('Visit the new school');
  await transition.locator('#action-staff-new').fill('Mohamed');
  await page
    .getByRole('option', { name: /Mohamed/ })
    .first()
    .click();
  await fillDate(transition.locator('#due-date-new'), '2020-01-01');
  await expectNoViolations(page, 'form of a transition action');
  await transition.getByRole('button', { name: 'Save' }).click();
  const action = transition.locator('app-section-entry.action');
  await expect(action).toContainText('Overdue');
  await action.getByRole('checkbox', { name: /^Done/ }).check();
  await expect(action).toContainText('Done, ticked by');
  await expect(action).not.toContainText('Overdue');

  // The family role comes with what the catalog suggests, and the Supervisor writes it in other words.
  await sections.getByRole('button', { name: 'Add a family role' }).click();
  const family = sections.locator('app-family-role-card');
  const practice = family.locator('app-section-entry.practice');
  await expect(practice).toContainText('Sit at the dinner table');
  await expect(practice).toContainText('Filled in from the catalog');
  await practice.getByRole('button', { name: 'Edit' }).click();
  await practice.locator('textarea[id^="instruction-en-"]').fill('Sit for ten minutes at dinner');
  await practice.getByRole('button', { name: 'Save' }).click();
  await expect(practice).toContainText('Sit for ten minutes at dinner');
  await expect(practice).not.toContainText('Filled in from the catalog');
  const contact = family.locator('app-section-entry').first();
  await contact.getByRole('button', { name: 'Edit' }).click();
  await contact.locator('#family-contactHow').fill('By phone');
  await contact.locator('#family-contactHowOften').fill('Every week');
  await contact.locator('#family-guidance').fill('Praise him when he stays');
  await contact.getByRole('button', { name: 'Save' }).click();
  await expect(contact).toContainText('Praise him when he stays');
  await expectNoViolations(page, 'IEP with optional sections');

  // The specialist reads all of it, and there is nothing to change it with.
  await theirs.goto(iepPath);
  const read = theirs.locator('app-optional-sections');
  await expect(read.locator('app-section-card')).toHaveCount(3);
  for (const text of [
    'Leaves his seat',
    'Asks for a break',
    'Visit the new school',
    'Done, ticked by',
    'Sit for ten minutes at dinner',
    'Every week',
  ]) {
    await expect(read).toContainText(text);
  }
  await expect(read.getByRole('button')).toHaveCount(0);
  await expect(read.getByRole('checkbox')).toHaveCount(0);
  await expectNoViolations(theirs, 'optional sections as a specialist');

  await theirs.context().close();
});
