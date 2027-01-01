import { Page } from '@playwright/test';
import { guardianOf, overflow, signInAsGuardian } from '../diagnosis/guardian-support';
import { dayFromNow, expect, expectNoViolations, openedDialog, run, test } from '../support';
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
const UPDATED = `Even better than we thought ${run}`;
const REASON = `Results of another student ${run}`;

/** Expects so many sheets on paper. Only headless Chromium makes a PDF to count them in, so another browser skips this. */
async function expectSheets(page: Page, count: number): Promise<void> {
  if (page.context().browser()?.browserType().name() !== 'chromium') return;
  await page.evaluate(() => document.fonts.ready);
  const pdf = await page.pdf({ preferCSSPageSize: true });
  const sheets = pdf.toString('latin1').match(/\/Type\s*\/Page(?![a-z])/g)?.length ?? 0;
  expect(sheets).toBe(count);
}

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('main').getByRole('button', { name, exact: typeof name === 'string' });

/**
 * A progress report (masara_docs#101). Mohamed, a Specialist in Riyadh, gives the only session service and is responsible for both
 * objectives. He records one session, which gives the first objective 75% and the second nothing. A new Head Supervisor makes the
 * report and publishes it, and the father reads it on a phone in Arabic and prints it. Then there is an updated version, which is
 * withdrawn in the end. Every name is made up.
 */
test('a Supervisor publishes, updates and withdraws a progress report, and a guardian reads and prints it in Arabic', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(420_000);
  const { ahmed, head, theirs, studentId, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'ProgressReport', email: 'iep-report', discipline: 'PR', service: 'E2EIEPT' },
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
  const child = guardian.locator('app-child-cards');
  const objective = (of: Page, name: string) => of.locator('.objective').filter({ hasText: name });
  const today = dayFromNow(0);
  let report = '';
  let discussion = '';

  await test.step('a Supervisor makes a Draft of it', async () => {
    await page.goto(`/iep/ieps/${iepId}`);
    const reports = page.locator('app-reports-card');
    await reports.getByRole('button', { name: 'Create a report' }).click();
    // The last three months, as far as the IEP goes back.
    await expect(reports.getByLabel('First day')).toHaveValue(day(today));
    await expect(reports.getByLabel('Last day')).toHaveValue(day(today));
    await expectNoViolations(page, 'form of a progress report');
    await reports.getByRole('button', { name: 'Create a report' }).click();
    await expect(page).toHaveURL(/\/iep\/reports\/[\w-]+$/);
    report = new URL(page.url()).pathname;
    await expect(
      objective(page, ASKS).getByRole('img', { name: '3 of 5, progressing' }),
    ).toBeVisible();

    // It waits on the overview of the branch, and the guardian knows nothing of it.
    await page.goto('/home');
    await page.locator('app-head-supervisor .branches a').filter({ hasText: 'Riyadh' }).click();
    const row = page.locator('app-overview-row').filter({ hasText: `ProgressReport ${run}` });
    await expect(row).toContainText('A progress report to publish');
    await guardian.goto('/home');
    await expect(child).toContainText(`ProgressReport ${run}`);
    await expect(main).not.toContainText('تقرير تقدم');
    await row.getByRole('link', { name: /^Open the report/ }).click();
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
    await child
      .getByRole('group', { name: 'جديد لكم' })
      .getByRole('link', { name: /تقرير تقدم/ })
      .tap();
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
    discussion = new URL(guardian.url()).pathname;
    await main.locator('.report').getByRole('link').tap();
    await expect(guardian.locator('.headline')).toBeVisible();

    await page.reload();
    await page.getByRole('link', { name: 'Open the discussion' }).click();
    await expect(page.getByRole('main')).toContainText(question);
    await expect(page.locator('.report').getByRole('link')).toHaveAttribute('href', report);
  });

  const first = new URL(guardian.url()).pathname;

  await test.step('the guardian prints it on one page, also with 25 skills and a long message', async () => {
    await guardian.getByRole('link', { name: 'طباعة' }).tap();
    await expect(guardian).toHaveURL(`${first}/print`);
    const sheet = guardian.locator('app-printed-report');
    await expect(sheet).toContainText(MESSAGE);
    await expect(sheet.locator('tbody tr')).toHaveCount(2);
    await expect(sheet.locator('tbody tr').first()).toContainText(ASKS);
    await expect(sheet).not.toContainText(NOTE);
    await expect(sheet.getByRole('button')).toHaveCount(0);
    expect(await overflow(guardian)).toBe(0);
    await expectNoViolations(guardian, 'report laid out for paper');
    await expectSheets(guardian, 1);

    const answer = '**/api/v1/iep/my-children/*/reports/*';
    const withMore = (skills: number, message: string) =>
      guardian.route(answer, async (route) => {
        const response = await route.fetch();
        const json = await response.json();
        const [skill] = json.content.skills;
        json.content.skills = Array.from({ length: skills }, () => skill);
        json.content.message = message;
        await route.fulfill({ response, json });
      });
    await withMore(25, 'يتقدّم في المهارات خطوة بعد خطوة. '.repeat(40));
    await guardian.reload();
    await expect(sheet.locator('tbody tr')).toHaveCount(25);
    await expectSheets(guardian, 1);

    // What cannot fit goes on to a second page.
    await guardian.unroute(answer);
    await withMore(45, 'يتقدّم في المهارات خطوة بعد خطوة. '.repeat(55));
    await guardian.reload();
    await expect(sheet.locator('tbody tr')).toHaveCount(45);
    await expectSheets(guardian, 2);
    await guardian.unroute(answer);
  });

  await test.step('a Supervisor publishes an updated version, and the guardian reads that one', async () => {
    await page.goto(report);
    await button(page, 'Publish an updated version').click();
    await expect(page.locator('.facts')).toContainText(
      'The guardians still read the version before',
    );
    expect(new URL(page.url()).pathname).not.toBe(report);
    // The texts of the one before came along, and the internal note did not.
    await expect(page.getByRole('main')).toContainText(MESSAGE);
    await expect(page.getByRole('main')).not.toContainText(NOTE);
    await button(page, /^Edit Message/).click();
    await page.getByLabel('Message to the guardian').fill(UPDATED);
    await button(page, /^Save Message/).click();
    await expect(page.getByLabel('Message to the guardian')).toHaveCount(0);
    await expectNoViolations(page, 'Draft of an updated version');
    await guardian.goto(first);
    await expect(main).toContainText(MESSAGE);

    await button(page, 'Publish').click();
    const question = page.getByRole('dialog');
    await expect(question).toContainText('is told that the report was updated');
    await question.getByRole('button', { name: 'Publish' }).click();
    await expect(page.locator('.facts app-tag')).toHaveText('Published');
    await page.getByText('Versions of this report (2)').click();
    await expect(page.locator('.versions li')).toContainText([/Published/, /Older version/]);

    await guardian.goto('/home');
    await expect(child.getByRole('link', { name: /^تقرير تقدم محدّث/ })).toBeVisible();
    // The link in the message about the first one leads to the newest, and Back does not stop at the old one.
    await guardian.goto(first);
    await expect(guardian).not.toHaveURL(first);
    await expect(main).toContainText(UPDATED);
    await expect(main).not.toContainText(MESSAGE);
    await expect(guardian.locator('.period')).toContainText('حُدّث في');
    await expectNoViolations(guardian, 'letter of an updated version');
    await guardian.goBack();
    await expect(guardian).toHaveURL('/home');
  });

  await test.step('a Supervisor withdraws it, and for the guardian it is gone', async () => {
    await page.reload();
    await button(page, 'Withdraw').click();
    const dialog = await openedDialog(page);
    await expect(dialog).toContainText('The guardians can no longer read this report');
    const send = dialog.getByRole('button', { name: 'Withdraw the report' });
    await send.click();
    await expect(dialog).toContainText('This field is required.');
    await expectNoViolations(page, 'withdrawing a report');
    await dialog.getByLabel('Reason').fill(REASON);
    await send.click();
    await expect(page.locator('.facts app-tag')).toHaveText('Withdrawn');
    await expect(page.locator('.facts')).toContainText(REASON);
    await expect(button(page, /Withdraw|Publish/)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'See what the guardian sees' })).toBeFocused();

    await guardian.goto(first);
    await expect(main.getByRole('alert')).toContainText('لم يُعثر على هذا التقرير');
    await guardian.goto('/home');
    await expect(child).toBeVisible();
    await expect(main).not.toContainText('تقرير تقدم');
    await guardian.goto(`/my-children/${studentId}`);
    await expect(guardian.getByRole('link', { name: 'فتح الخطة' })).toBeVisible();
    await expect(guardian.getByRole('link', { name: /^تقرير من/ })).toHaveCount(0);

    // What was written about it is still there to read, once the other module has been told.
    await expect(async () => {
      await guardian.goto(discussion);
      await expect(main).toContainText('سحبت المدرسة هذا التقرير', { timeout: 2000 });
    }).toPass({ timeout: 30_000 });
    await expect(main).toContainText('ماذا نفعل في البيت؟');
    await expect(main).not.toContainText(REASON);
    await expect(main.getByRole('textbox')).toHaveCount(0);
    await expect(main.locator('.report').getByRole('link')).toHaveCount(0);
    await expectNoViolations(guardian, 'discussion of a withdrawn report');
  });

  await guardian.context().close();
  await theirs.context().close();
});
