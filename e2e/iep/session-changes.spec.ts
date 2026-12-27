import { Page } from '@playwright/test';
import { guardianOf, overflow, signInAsGuardian } from '../diagnosis/guardian-support';
import {
  ApiAs,
  MOHAMED,
  choose,
  dayFromNow,
  expect,
  expectNoViolations,
  run,
  signIn,
  test,
  uniqueEmail,
} from '../support';
import { activate, fromMenu, startedDraft, writeWithResponsible } from './iep-support';
import { card, newPhone, press, running, shown, studentIn, toBoard } from './session-support';

const ABOUT = 'SessionChanges';
const ASKS = `Asks for water ${run}`;
const PASSWORD = 'Changes#2026-pass';

/** The addresses of the first sessions of the only service, by number. None of them has a day. */
async function sessionPaths(head: ApiAs, iepId: string): Promise<string[]> {
  const iep = `/api/v1/iep/ieps/${iepId}`;
  const { services } = await head.get<{ services: { id: string }[] }>(`${iep}/sessions`);
  const { items } = await head.get<{ items: { id: string }[] }>(
    `${iep}/session-services/${services[0].id}/sessions/undated`,
  );
  return items.map(({ id }) => `/iep/sessions/${id}`);
}

const record = (page: Page) => page.locator('app-session-record-view');
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
const sheet = (page: Page) => page.getByRole('dialog');

/** Records this score on the board that is open, and signs it. */
async function sign(page: Page, score: string): Promise<void> {
  await press(card(page, ASKS), score);
  await press(page, 'Finish session');
  await press(sheet(page), 'Sign');
  await expect(heading(page, 'The session is complete')).toBeFocused();
}

/** Proposes this score for the Complete session that is open. */
async function propose(page: Page, score: string, reason: string, check?: () => Promise<void>) {
  await press(page, 'Propose a change');
  await expect(heading(page, 'Propose a change')).toBeFocused();
  await press(card(page, ASKS), score);
  await press(page, 'Check and send');
  await expect(sheet(page)).toContainText('The old values count until a Supervisor decides.');
  await sheet(page).getByLabel('Reason for the change').fill(reason);
  await check?.();
  await press(sheet(page), 'Send to a Supervisor');
  await expect(sheet(page)).toHaveCount(0);
  await expect(heading(page, 'A change waits for a Supervisor')).toBeVisible();
}

/**
 * What happens around a recorded session (masara_docs#91), on phones. Mohamed, a Specialist in Riyadh, gives the only session service and is
 * responsible for its objective. A second staff member is on the care team too, and a new Head Supervisor decides. No session has a day, so
 * the run can be on any day of the week. Every name is made up.
 */
test('a session is not held, held by a substitute, changed with a reason, hidden from the guardian and left unfinished', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(480_000);
  const { ahmed, head, theirs, studentId, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: ABOUT, email: 'iep-changes', discipline: 'IJ', service: 'E2EIEJA' },
  );
  await theirs.context().close();
  await writeWithResponsible(head, iepId, ASKS, specialistId);
  await activate(head, iepId, {
    providerId: specialistId,
    serviceId: service.id,
    endDate: dayFromNow(62),
  });

  const colleagueName = `Substitute ${run}`;
  const colleagueEmail = uniqueEmail('iep-changes-substitute');
  const colleague = await ahmed.createUser(colleagueName, colleagueEmail, [
    { roleId: await ahmed.roleId('teacher'), branchId: await ahmed.branchId('RUH') },
  ]);
  await ApiAs.replaceTemporaryPassword(
    request,
    colleagueEmail,
    colleague.temporaryPassword,
    PASSWORD,
  );
  await head.post(`/api/v1/diagnosis/students/${studentId}/care-team`, { userId: colleague.id });
  const supervisorEmail = uniqueEmail('iep-changes-phone');
  await ahmed.createHeadSupervisor(supervisorEmail, PASSWORD);
  const father = await guardianOf(request, ahmed, studentId, 'iep-changes-father', 101);

  const [notHeld, bySubstitute, changed, incomplete] = await sessionPaths(head, iepId);
  const teacher = await newPhone(browser);
  await signIn(teacher, MOHAMED);
  const supervisor = await newPhone(browser);
  await signIn(supervisor, supervisorEmail, PASSWORD);
  const iepPath = `/iep/ieps/${iepId}`;

  await test.step('a teacher marks a session Not held with a text, and sets it back', async () => {
    await teacher.goto(notHeld);
    await expect(heading(teacher, 'Planned session')).toBeVisible();
    await press(teacher, 'Not held');
    await teacher.getByRole('radio', { name: 'Another reason' }).check();
    await teacher.getByLabel('The other reason').fill(`A trip ${run}`);
    await expectNoViolations(teacher, 'form of a session that was not held');
    await press(teacher, 'Mark as not held');
    await expect(heading(teacher, 'This session was not held')).toBeFocused();
    await expect(teacher.getByText(`A trip ${run}`)).toBeVisible();
    expect(await overflow(teacher)).toBe(0);
    await press(teacher, 'Set back to planned');
    await expect(heading(teacher, 'Planned session')).toBeFocused();
    await expect(teacher.getByRole('button', { name: 'Start now', exact: true })).toBeVisible();
  });

  await test.step('a substitute holds a session, and the provider cannot start it', async () => {
    await supervisor.goto(bySubstitute);
    await press(supervisor, 'Set a substitute');
    await choose(supervisor.locator('#substitute'), colleagueName);
    await press(supervisor, 'Save');
    await expect(supervisor.getByText(shown('holds this session in place of'))).toBeVisible();
    await expect(supervisor.getByRole('button', { name: 'Change the substitute' })).toBeVisible();

    await teacher.goto(bySubstitute);
    await expect(teacher.getByText('So you cannot start or record it.')).toBeVisible();
    await expect(teacher.getByRole('button', { name: 'Start now', exact: true })).toHaveCount(0);

    const substitute = await newPhone(browser);
    await signIn(substitute, colleagueEmail, PASSWORD);
    const student = await studentIn(substitute, ABOUT);
    await expect(student).toContainText('In place of');
    await student.getByRole('button', { name: /^Start/ }).tap();
    await toBoard(substitute);
    await expect(substitute).toHaveURL(new RegExp(`${bySubstitute}$`));
    await expect(substitute.locator('.line')).toContainText('Objectives of');
    // The board stays what they see first: the scores are above the bar, before anybody scrolls.
    const lowest = await card(substitute, ASKS)
      .locator('.choice')
      .evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().bottom)));
    const bar = (await substitute.locator('app-record-bar').boundingBox())!;
    expect(lowest).toBeLessThanOrEqual(bar.y);
    await sign(substitute, '5');
    await substitute.context().close();
  });

  await test.step('a teacher proposes a change, which a Supervisor finds and accepts', async () => {
    await teacher.goto(changed);
    await press(teacher, 'Start now');
    await expect(running(teacher)).toBeFocused();
    await sign(teacher, '7');
    await propose(teacher, '8', `Typed it wrong ${run}`, () =>
      expectNoViolations(teacher, 'sheet of a proposed change'),
    );
    // The old value counts until then.
    await expect(record(teacher)).toContainText(shown('7 / 10'));

    await supervisor.goto(iepPath);
    await supervisor.locator('app-sessions-card .to-decide').getByRole('link').tap();
    await expect(supervisor).toHaveURL(new RegExp(`${changed}$`));
    const waiting = supervisor.locator('app-waiting-change');
    await expect(waiting).toContainText('A change waits for your decision');
    await expect(waiting).toContainText(`Typed it wrong ${run}`);
    await expect(waiting).toContainText(shown('8 / 10'));
    await expectNoViolations(supervisor, 'decision on a change of a session');
    await press(waiting, 'Accept');
    await expect(heading(supervisor, 'The session is complete')).toBeFocused();
    await expect(record(supervisor)).toContainText(shown('8 / 10'));
  });

  await test.step('a second change is rejected with a reason that the teacher reads', async () => {
    await teacher.reload();
    await expect(record(teacher)).toContainText(shown('8 / 10'));
    await propose(teacher, '9', 'It was even better');
    await supervisor.reload();
    await press(supervisor, 'Reject');
    await supervisor.getByLabel('Reason for the rejection').fill(`The notes say 8 ${run}`);
    await press(supervisor, 'Reject the change');
    await expect(supervisor.locator('app-waiting-change')).toHaveCount(0);

    await teacher.reload();
    await expect(record(teacher)).toContainText(shown('8 / 10'));
    const past = teacher.locator('app-past-changes');
    await expect(past.getByText(`The notes say 8 ${run}`)).toBeHidden();
    await past.getByText('Earlier changes: 2').tap();
    await expect(past.getByText(`The notes say 8 ${run}`)).toBeVisible();
    expect(await overflow(teacher)).toBe(0);
  });

  await test.step('the guardian reads the session that is shown, and not the one that is hidden', async () => {
    await supervisor.goto(bySubstitute);
    const setting = supervisor.locator('app-session-guardian');
    await expect(setting).toContainText('session details are turned off for the whole IEP');
    await press(setting, 'Hide it from the guardian');
    await expect(setting.getByRole('button', { name: 'Show it to the guardian' })).toBeVisible();

    await supervisor.goto(iepPath);
    const view = supervisor.locator('app-guardian-view-card');
    await press(view, /^Edit/);
    await view.getByRole('checkbox', { name: 'Session details and notes' }).check();
    await press(view, 'Save');
    await expect(view.getByRole('checkbox')).toHaveCount(0);
    await supervisor.goto(bySubstitute);
    await expect(setting).toContainText('This session is hidden from the guardian.');

    const guardian = await newPhone(browser, 'ar');
    await signInAsGuardian(guardian, father);
    await guardian.goto(`/my-children/${studentId}/iep`);
    const sessions = guardian.locator('app-my-iep-sessions .sessions');
    await expect(sessions.locator(':scope > ul > li')).toHaveCount(1);
    await expect(sessions).toContainText(shown('8 من 10'));
    await expect(sessions).not.toContainText(shown('5 من 10'));
    // Neither that there is another one, nor that this one was changed.
    await expect(guardian.getByRole('main')).not.toContainText(/مخفي|تعديل|Typed it wrong/);
    expect(await overflow(guardian)).toBe(0);
    await expectNoViolations(guardian, "sessions on a guardian's page in Arabic");
    await guardian.context().close();
  });

  await test.step('completing the IEP lists a session that is not finished, and "End anyway" leaves it so', async () => {
    await teacher.goto(incomplete);
    await press(teacher, 'Start now');
    await expect(running(teacher)).toBeFocused();
    await press(teacher, 'Finish session');
    await press(sheet(teacher), 'Sign');
    await press(sheet(teacher), 'Sign and finish later');
    await expect(heading(teacher, 'Incomplete session')).toBeFocused();

    await supervisor.goto(iepPath);
    await fromMenu(supervisor, 'End or extend', 'End as completed');
    const dialog = supervisor.locator('app-complete-dialog');
    await press(dialog, 'End as completed');
    const link = dialog.getByRole('link', { name: /^\s*Incomplete session: / });
    await expect(link).toHaveAttribute('href', incomplete);
    await expect(dialog.getByRole('button', { name: 'Wait', exact: true })).toBeVisible();
    await expect(dialog).toContainText('they never count');
    await expectNoViolations(supervisor, 'completion with an unfinished session');
    await press(dialog, 'End anyway');
    await press(sheet(supervisor).filter({ hasText: 'Start a re-diagnosis too?' }), 'Not now');
    await expect(supervisor.locator('app-end-card')).toContainText('This IEP is completed');

    await teacher.reload();
    await expect(teacher.getByText('This session was never finished')).toBeVisible();
    await expect(teacher.locator('app-record-bar')).toHaveCount(0);
    // The one that was set back is taken by the end.
    await teacher.goto(notHeld);
    await expect(heading(teacher, 'This session was not held')).toBeVisible();
    await expect(
      teacher.getByText('The IEP ended while this session was still planned.'),
    ).toBeVisible();
    await expect(teacher.getByRole('button', { name: 'Set back to planned' })).toHaveCount(0);
  });

  for (const one of [teacher, supervisor]) await one.context().close();
});
