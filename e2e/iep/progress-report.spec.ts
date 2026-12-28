import { Page } from '@playwright/test';
import { guardianOf, overflow, signInAsGuardian } from '../diagnosis/guardian-support';
import { dayFromNow, expect, expectNoViolations, run, test } from '../support';
import {
  activate,
  sessionPaths,
  shown as day,
  startedDraft,
  writeWithResponsible,
} from './iep-support';
import { card, newPhone, running } from './session-support';

const ASKS = `Asks for a break ${run}`;
const NAMES = `Names animals ${run}`;
const MESSAGE = `A good start ${run}`;
const COMMENT = `Give him time to ask ${run}`;
const NOTE = `He was tired ${run}`;

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('main').getByRole('button', { name, exact: typeof name === 'string' });

/**
 * A progress report (masara_docs#101). Mohamed, a Specialist in Riyadh, gives the only session service and is responsible for both
 * objectives. He records one session, which gives the first objective 75% and the second nothing. A new Head Supervisor makes the
 * report and publishes it, and the father reads it on a phone in Arabic. Every name is made up.
 */
test('a Supervisor publishes a progress report, and a guardian reads it on a phone in Arabic', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(300_000);
  const { ahmed, head, theirs, studentId, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'ProgressReport', email: 'iep-report', discipline: 'IR', service: 'E2EIERA' },
  );
  const father = await guardianOf(request, ahmed, studentId, 'iep-report-father', 101);
  const iep = `/api/v1/iep/ieps/${iepId}`;
  const asks = await writeWithResponsible(head, iepId, ASKS, specialistId);
  await writeWithResponsible(head, iepId, NAMES, specialistId);
  await head.send('put', `${iep}/objectives/${asks}`, {
    objective: {
      ...{ measurementType: 'Rating', unit: null, target: 8, direction: null, trials: null },
      ...{ minimumAttempts: null, priority: 1, strategyId: null, pointIds: [] },
      masteryRule: { sessions: 3, consecutive: true },
    },
  });
  // Without a baseline nobody knows how much of the way it is, so there would be no bar.
  await head.send('put', `${iep}/objectives/${asks}/baseline`, {
    ...{ baseline: 4, baselineOn: dayFromNow(-1), reason: 'Seen in class' },
  });
  await activate(head, iepId, {
    providerId: specialistId,
    serviceId: service.id,
    guardianSees: ['GoalsAndObjectives', 'Services', 'Progress', 'FamilyRole'],
  });

  await test.step('a session is held', async () => {
    const [first] = await sessionPaths(head, iepId);
    await theirs.goto(first);
    await button(theirs, 'Start now').click();
    await expect(running(theirs)).toBeFocused();
    await card(theirs, ASKS).getByRole('button', { name: '7', exact: true }).click();
    await button(theirs, 'Finish session').click();
    await theirs.getByRole('dialog').getByRole('button', { name: 'Sign', exact: true }).click();
    await expect(theirs.getByRole('heading', { name: 'The session is complete' })).toBeFocused();
  });

  const guardian = await newPhone(browser, 'ar');
  await signInAsGuardian(guardian, father);
  const main = guardian.getByRole('main');
  const child = guardian.locator('.people');
  const objective = (of: Page, name: string) => of.locator('.objective').filter({ hasText: name });
  const today = dayFromNow(0);
  let report = '';

  await test.step('a Supervisor makes a Draft of it', async () => {
    await page.goto(`/iep/ieps/${iepId}`);
    const reports = page.locator('app-reports-card');
    await reports.getByRole('button', { name: 'Create a report' }).click();
    // The last three months, as far as the IEP goes back.
    await expect(reports.getByLabel('First day')).toHaveValue(today);
    await expect(reports.getByLabel('Last day')).toHaveValue(today);
    await expectNoViolations(page, 'form of a progress report');
    await reports.getByRole('button', { name: 'Create a report' }).click();
    await expect(page).toHaveURL(/\/iep\/reports\/[\w-]+$/);
    report = new URL(page.url()).pathname;
    await expect(
      objective(page, ASKS).getByRole('img', { name: '3 of 5, progressing' }),
    ).toBeVisible();

    // It waits on the home page, and the guardian knows nothing of it.
    await page.goto('/home');
    const task = page
      .locator('app-task-row')
      .filter({ hasText: 'Report to publish' })
      .filter({ hasText: `ProgressReport ${run}` });
    await expect(task).toHaveCount(1);
    await guardian.goto('/home');
    await expect(child).toContainText(`ProgressReport ${run}`);
    await expect(main).not.toContainText('تقرير تقدم');
    await task.getByRole('link').click();
    await expect(page).toHaveURL(report);
  });

  await test.step('who is responsible writes an internal note, and nothing else', async () => {
    await theirs.goto(report);
    await expect(button(theirs, /Publish|Discard/)).toHaveCount(0);
    await expect(theirs.getByRole('button', { name: /comment to the guardian/i })).toHaveCount(0);
    await button(theirs, new RegExp(`^Add an internal note.*${ASKS}`)).click();
    await theirs.getByLabel('Internal note, team only').fill(NOTE);
    await button(theirs, /^Save/).click();
    await expect(objective(theirs, ASKS)).toContainText(NOTE);
    await expectNoViolations(theirs, 'Draft report for a care team member');
  });

  await test.step('the Supervisor writes to the guardian, looks at the letter, and publishes it', async () => {
    await page.reload();
    await expect(objective(page, ASKS)).toContainText(NOTE);
    await button(page, new RegExp(`^Add a comment to the guardian.*${ASKS}`)).click();
    await page.getByLabel('Comment to the guardian').fill(COMMENT);
    await objective(page, ASKS).getByRole('button', { name: /^Save/ }).click();
    await expect(objective(page, ASKS)).toContainText(COMMENT);
    await page.getByLabel('Message to the guardian').fill(MESSAGE);
    await button(page, /^Save Message/).click();
    await expect(page.getByLabel('Message to the guardian')).toHaveCount(0);
    await expectNoViolations(page, 'Draft report for a Supervisor');

    await page.getByRole('link', { name: 'See what the guardian sees' }).click();
    const letter = page.locator('app-report-letter');
    await expect(letter).toContainText(MESSAGE);
    await expect(letter).not.toContainText(NOTE);
    await page.getByRole('link', { name: 'Back to the report' }).click();

    await button(page, 'Publish').click();
    const question = page.getByRole('dialog');
    await expect(question).toContainText('Every guardian of');
    await question.getByRole('button', { name: 'Publish' }).click();
    await expect(page.locator('.facts')).toContainText('Published');
    await expect(page.locator('.facts')).toContainText('No guardian has opened it yet');
    await expectNoViolations(page, 'published report for the staff');
  });

  await test.step('the guardian opens it from the home page', async () => {
    await guardian.goto('/home');
    await child.getByRole('link', { name: 'جديد لكم: تقرير تقدم' }).tap();
    await expect(guardian).toHaveURL(/\/my-children\/[\w-]+\/reports\/[\w-]+$/);
    await expect(guardian.locator('.headline')).toHaveText(/يعمل على مهارة واحدة/);
    await expect(main).toContainText(MESSAGE);
    const line = guardian.locator('.workingOn li');
    await expect(line).toHaveCount(1);
    await expect(line).toContainText(ASKS);
    await expect(line.getByRole('img', { name: '3 من 5، تتقدّم' })).toBeVisible();
    await expect(line).toContainText('تتقدّم');
    // The other one is folded away, with the sessions.
    await expect(main.getByText(NAMES)).toBeHidden();
    await guardian.getByText('الجلسات ومهارات أخرى').tap();
    await expect(main.getByText(NAMES)).toBeVisible();
    await expect(main).toContainText('الجلسات التي عُقدت: 1 من 1');
    await expect(main).not.toContainText(NOTE);
    await expect(main).not.toContainText('%');
    expect(await overflow(guardian)).toBe(0);
    await expectNoViolations(guardian, 'letter of a progress report');
  });

  await test.step('a skill has its numbers and its chart, and Back leads to the letter', async () => {
    await guardian.locator('.workingOn').getByRole('link').tap();
    const skill = guardian.locator('app-report-skill');
    await expect(skill.getByRole('heading', { name: ASKS })).toBeFocused();
    await expect(skill.locator('.numbers dd')).toHaveText([/7/, /7/, /8/]);
    await expect(skill.locator('.baseline')).toContainText(day(dayFromNow(-1)));
    await expect(skill.locator('.point[role=img]')).toHaveCount(1);
    await expect(skill).toContainText(COMMENT);
    expect(await overflow(guardian)).toBe(0);
    await expectNoViolations(guardian, 'skill of a progress report');
    await guardian.goBack();
    await expect(guardian.locator('.headline')).toBeVisible();
  });

  await test.step('it is not new any more, and can be found again', async () => {
    const letter = new URL(guardian.url()).pathname;
    await guardian.goto('/home');
    await expect(child).toBeVisible();
    await expect(main).not.toContainText('جديد لكم');
    await guardian.goto(`/my-children/${studentId}`);
    await guardian.getByRole('link', { name: /^تقرير من/ }).tap();
    await expect(guardian).toHaveURL(letter);
    // The address in the message about it leads there too.
    await guardian.goto(letter.replace('/reports/', '/iep/reports/'));
    await expect(guardian).toHaveURL(letter);
    await page.reload();
    await expect(page.locator('.openings')).toContainText('خالد');
  });

  await test.step('the guardian asks the Supervisor about it', async () => {
    await guardian.getByRole('link', { name: 'اسألوا المشرف' }).tap();
    const question = `ماذا نفعل في البيت؟ ${run}`;
    await guardian.getByLabel('رسالتكم').fill(question);
    await expectNoViolations(guardian, 'first message about a progress report');
    await guardian.getByRole('button', { name: 'إرسال' }).tap();
    await expect(guardian).toHaveURL(/\/conversations\/[\w-]+$/);
    await expect(main).toContainText(question);
    await main.locator('.report').getByRole('link').tap();
    await expect(guardian.locator('.headline')).toBeVisible();

    await page.reload();
    await page.getByRole('link', { name: 'Open the discussion' }).click();
    await expect(page.getByRole('main')).toContainText(question);
    await expect(page.locator('.report').getByRole('link')).toHaveAttribute('href', report);
  });

  await guardian.context().close();
  await theirs.context().close();
});
