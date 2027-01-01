import { Locator, Page } from '@playwright/test';
import { guardianOf, overflow, signInAsGuardian } from '../diagnosis/guardian-support';
import {
  dayFromNow,
  expect,
  expectNoViolations,
  openedDialog,
  run,
  signIn,
  test,
  uniqueEmail,
} from '../support';
import {
  activate,
  sessionPaths,
  shown as day,
  startedDraft,
  writeWithResponsible,
} from './iep-support';
import { card, newPhone, running, shown } from './session-support';

const ASKS = `Asks for a break ${run}`;
const NAMES = `Names animals ${run}`;
const MESSAGE = `A good start ${run}`;
const WRONG = `Typed the wrong number ${run}`;
const PASSWORD = 'StaffView#2026-pass';

const button = (root: Page | Locator, name: string | RegExp) =>
  root.getByRole('button', { name, exact: typeof name === 'string' });

/** Starts the session of this address, as somebody at a computer. */
async function start(page: Page, session: string): Promise<void> {
  await page.goto(session);
  await button(page, 'Start now').click();
  await expect(running(page)).toBeFocused();
}

/** Records this score on the board that is open, and signs it. */
async function sign(page: Page, objective: string, score: string): Promise<void> {
  await button(card(page, objective), score).click();
  await button(page, 'Finish session').click();
  await button(page.getByRole('dialog'), 'Sign').click();
  await expect(page.getByRole('heading', { name: 'The session is complete' })).toBeFocused();
}

/**
 * The staff view of a progress report (masara_docs#103). Mohamed, a Specialist in Riyadh, gives the only session service and is responsible
 * for both objectives. One session meets the mastery rule of the first, and he proposes to change it. The next one he leaves open. A new
 * Head Supervisor clears what waits on the report, publishes it, and updates it. Another one looks at it on a phone in Arabic. Every name
 * is made up.
 */
test('a Supervisor clears the decisions that wait on a report, publishes it, and publishes an updated version', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(420_000);
  const { ahmed, head, theirs, studentId, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'StaffView', email: 'iep-staff-view', discipline: 'SV', service: 'E2EIEVA' },
  );
  const father = await guardianOf(request, ahmed, studentId, 'iep-staff-view-father', 103);
  const supervisorEmail = uniqueEmail('iep-staff-view-phone');
  await ahmed.createHeadSupervisor(supervisorEmail, PASSWORD);
  const iep = `/api/v1/iep/ieps/${iepId}`;
  const asks = await writeWithResponsible(head, iepId, ASKS, specialistId);
  await writeWithResponsible(head, iepId, NAMES, specialistId);
  await head.send('put', `${iep}/objectives/${asks}`, {
    objective: {
      ...{ measurementType: 'Rating', unit: null, target: 8, direction: null, trials: null },
      ...{ minimumAttempts: null, priority: 1, strategyId: null, pointIds: [] },
      masteryRule: { sessions: 1, consecutive: true },
    },
  });
  await activate(head, iepId, {
    providerId: specialistId,
    serviceId: service.id,
    guardianSees: ['GoalsAndObjectives', 'Services', 'Progress'],
  });
  const [first, second] = await sessionPaths(head, iepId);
  const today = dayFromNow(0);
  const decisions = page.locator('app-report-decisions');
  const lines = decisions.locator('.decision');
  const information = page.locator('app-report-information');
  let report = '';

  await test.step('a session meets the rule, a change of it is proposed, and the next one is open', async () => {
    await start(theirs, first);
    await sign(theirs, ASKS, '8');
    await button(theirs, 'Propose a change').click();
    await button(card(theirs, ASKS), '9').click();
    await button(theirs, 'Check and send').click();
    const sheet = await openedDialog(theirs);
    await sheet.getByLabel('Reason for the change').fill(WRONG);
    await button(sheet, 'Send to a Supervisor').click();
    await expect(
      theirs.getByRole('heading', { name: 'A change waits for a Supervisor' }),
    ).toBeVisible();
    await start(theirs, second);
  });

  await test.step('the report has what waits first, and what is for information closed', async () => {
    await page.goto(`/iep/ieps/${iepId}`);
    const reports = page.locator('app-reports-card');
    await button(reports, 'Create a report').click();
    await button(reports, 'Create a report').click();
    await expect(page).toHaveURL(/\/iep\/reports\/[\w-]+$/);
    report = new URL(page.url()).pathname;
    await expect(lines).toHaveCount(2);
    await expect(lines.first()).toContainText(ASKS);
    await expect(lines.last()).toContainText(WRONG);
    await expect(lines.last()).toContainText('8 / 10');
    await expect(lines.last()).toContainText('9 / 10');
    await expect(information.getByRole('link')).toBeHidden();
    await information.getByText('For information (1)').click();
    await expect(information).toContainText(`${day(today)}`);
    await expect(information).toContainText('Draft, not signed yet');
    await expect(information.getByRole('link')).toHaveAttribute('href', second);
    await expectNoViolations(page, 'staff view of a Draft report');
  });

  await test.step('who gives the sessions sees what waits, and decides nothing', async () => {
    await theirs.goto(report);
    const waiting = theirs.locator('app-report-decisions');
    await expect(waiting.getByRole('heading', { level: 2 })).toHaveText('Waits for a Supervisor');
    await expect(waiting.locator('.decision')).toHaveCount(2);
    await expect(waiting.getByRole('button')).toHaveCount(0);
  });

  await test.step('on a phone in Arabic the decisions are the first card', async () => {
    const phone = await newPhone(browser, 'ar');
    await signIn(phone, supervisorEmail, PASSWORD);
    await phone.goto(report);
    const main = phone.getByRole('main');
    await expect(main.getByRole('heading', { level: 2 }).first()).toHaveText('بانتظار قرارك');
    await expect(main.getByRole('button', { name: /^تأكيد الإتقان/ })).toBeVisible();
    await phone.getByText('للعلم (1)').tap();
    expect(await overflow(phone)).toBe(0);
    await expectNoViolations(phone, 'staff view on a phone');
    await phone.context().close();
  });

  await test.step('each button clears its line, and what is typed stays', async () => {
    await page.getByLabel('Message to the guardian').fill(MESSAGE);
    await button(lines.last(), /^Accept the change/).click();
    await expect(lines).toHaveCount(1);
    await button(lines, /^Confirm mastery/).click();
    await button(page.getByRole('dialog'), 'Confirm mastery').click();
    await expect(lines).toHaveCount(0);
    await expect(decisions).toContainText('Nothing waits for your decision.');
    await expect(decisions.getByRole('heading', { level: 2 })).toBeFocused();
    await expect(page.locator('.objective').filter({ hasText: ASKS })).toContainText('mastered');
    await expect(page.getByLabel('Message to the guardian')).toHaveValue(MESSAGE);
  });

  await test.step('it is published, and a session that is completed later makes it out of date', async () => {
    await button(page, /^Save Message/).click();
    await expect(page.getByLabel('Message to the guardian')).toHaveCount(0);
    await button(page, 'Publish').click();
    await button(page.getByRole('dialog'), 'Publish').click();
    await expect(page.locator('.standing app-tag')).toHaveText('Published');

    await theirs.goto(second);
    await sign(theirs, NAMES, '5');
    await page.reload();
    await expect(lines).toHaveCount(1);
    await expect(lines).toContainText('Data changed after publishing');
    await expectNoViolations(page, 'staff view of a report whose data changed');
  });

  await test.step('the guardian reads nothing of it', async () => {
    const guardian = await newPhone(browser, 'ar');
    await signInAsGuardian(guardian, father);
    await guardian.goto(`/my-children/${studentId}${report.replace('/iep', '')}`);
    const main = guardian.getByRole('main');
    await expect(main).toContainText(MESSAGE);
    await expect(main).not.toContainText(WRONG);
    await expect(main).not.toContainText(/للعلم|بانتظار قرار|تغيّرت البيانات/);
    await guardian.context().close();
  });

  await test.step('an updated version clears the last line', async () => {
    await button(lines, 'Publish an updated version').click();
    await expect(page).not.toHaveURL(new RegExp(`${report}$`));
    await expect(decisions).toContainText('Nothing waits for your decision.');
    await button(page, 'Publish').click();
    await button(page.getByRole('dialog'), 'Publish').click();
    await expect(page.locator('.standing app-tag')).toHaveText('Published');
    await expect(lines).toHaveCount(0);
    await expect(page.locator('.standing')).toContainText(shown(`${day(today)} – ${day(today)}`));
  });

  await theirs.context().close();
});
