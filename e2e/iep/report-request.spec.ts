import { Page } from '@playwright/test';
import { guardianOf, overflow, signInAsGuardian } from '../diagnosis/guardian-support';
import {
  choose,
  dayFromNow,
  expect,
  expectNoViolations,
  openMore,
  openedDialog,
  run,
  test,
} from '../support';
import {
  activate,
  sessionPaths,
  shown as day,
  startedDraft,
  writeWithResponsible,
} from './iep-support';
import { card, newPhone, running } from './session-support';

const ASKS = `Asks for a break ${run}`;
const NOTE = `نلتقي بالطبيب يوم الأحد ${run}`;
const MESSAGE = `A good start ${run}`;

/**
 * Report requests (masara_docs#109). The father of a student with an Active IEP asks for a progress report on a phone in Arabic,
 * without a note and with one. A new Head Supervisor makes a report for the second request, and links the same report to the first.
 * The father opens it from the line. It is then removed from one, and withdrawn. Every name is made up.
 */
test('a guardian asks for a progress report, and a Supervisor answers with a new and with a published one', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(420_000);
  const { ahmed, head, theirs, studentId, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'ReportRequest', email: 'iep-request', discipline: 'RQ', service: 'E2EIERQ' },
  );
  const father = await guardianOf(request, ahmed, studentId, 'iep-request-father', 109);
  const asks = await writeWithResponsible(head, iepId, ASKS, specialistId);
  await head.send('put', `/api/v1/iep/ieps/${iepId}/objectives/${asks}`, {
    objective: {
      ...{ measurementType: 'Rating', unit: null, target: 8, direction: null, trials: null },
      ...{ minimumAttempts: null, priority: 1, strategyId: null, pointIds: [] },
      masteryRule: { sessions: 3, consecutive: true },
    },
  });
  await activate(head, iepId, {
    providerId: specialistId,
    serviceId: service.id,
    guardianSees: ['GoalsAndObjectives', 'Services', 'Progress'],
  });
  await test.step('a session is held', async () => {
    const [first] = await sessionPaths(head, iepId);
    await theirs.goto(first);
    await theirs.getByRole('main').getByRole('button', { name: 'Start now', exact: true }).click();
    await expect(running(theirs)).toBeFocused();
    await card(theirs, ASKS).getByRole('button', { name: '7', exact: true }).click();
    await theirs
      .getByRole('main')
      .getByRole('button', { name: 'Finish session', exact: true })
      .click();
    await theirs.getByRole('dialog').getByRole('button', { name: 'Sign', exact: true }).click();
    await expect(theirs.getByRole('heading', { name: 'The session is complete' })).toBeFocused();
  });

  const guardian = await newPhone(browser, 'ar');
  await signInAsGuardian(guardian, father);
  const dialogOf = (of: Page) => of.getByRole('dialog');
  const report = (of: Page) => of.locator('app-linked-report');
  const answers = page.locator('app-report-request-answers');
  const today = day(dayFromNow(0));

  /** From the reports of the child to the conversation. */
  const ask = async (note?: string) => {
    await guardian.goto(`/my-children/${studentId}`);
    await guardian.getByRole('button', { name: 'طلب تقرير' }).tap();
    await expect(dialogOf(guardian)).toContainText('مشرفي التربية الخاصة');
    if (note) await guardian.getByLabel('ملاحظة (اختياري)').fill(note);
    expect(await overflow(guardian)).toBe(0);
    await expectNoViolations(guardian, 'asking for a progress report');
    await dialogOf(guardian).getByRole('button', { name: 'إرسال الطلب' }).tap();
    await expect(guardian).toHaveURL(/\/conversations\/[\w-]+$/);
    await expect(guardian.locator('h1')).toContainText('طلب تقرير');
    await expect(guardian.locator('h1')).toContainText(today);
    await expect(guardian.locator('app-report-request-answers')).toHaveCount(0);
    return new URL(guardian.url()).pathname;
  };
  let withoutNote = '';
  let withNote = '';

  await test.step('the guardian asks without a note, and again with one', async () => {
    withoutNote = await ask();
    await expect(guardian.getByRole('main')).toContainText('لا توجد رسائل بعد');
    withNote = await ask(NOTE);
    expect(withNote).not.toBe(withoutNote);
    await expect(guardian.locator('app-conversation-message')).toContainText(NOTE);
  });

  let made = '';
  await test.step('a Supervisor makes a report for the request', async () => {
    await page.goto(withNote);
    await expect(page.locator('h1')).toContainText('Report request');
    await expectNoViolations(page, 'report request for a Supervisor');
    await answers.getByRole('link', { name: 'Make a report' }).click();
    const reports = page.locator('app-reports-card');
    await expect(reports).toContainText('The guardian asked for this report');
    await expect(reports.getByLabel('First day')).toBeFocused();
    await expectNoViolations(page, 'form of a report for a request');
    await reports.getByRole('button', { name: 'Create a report' }).click();
    await expect(page).toHaveURL(/\/iep\/reports\/[\w-]+$/);
    made = new URL(page.url()).pathname;
    await expect(page.locator('.facts .request a')).toHaveAttribute('href', withNote);

    // Nothing is in the conversation before it is published.
    await guardian.reload();
    await expect(guardian.locator('app-conversation-message')).toContainText(NOTE);
    await expect(report(guardian)).toHaveCount(0);

    await page.getByLabel('Message to the guardian').fill(MESSAGE);
    await page.getByRole('button', { name: /^Save Message/ }).click();
    await expect(page.getByLabel('Message to the guardian')).toHaveCount(0);
    await page.getByRole('main').getByRole('button', { name: 'Publish', exact: true }).click();
    await dialogOf(page).getByRole('button', { name: 'Publish' }).click();
    await expect(page.locator('.facts app-tag')).toHaveText('Published');
    // The page of the guardian is told, once the other module knows.
    await expect(report(guardian)).toContainText(today, { timeout: 30_000 });
    await expect(guardian.locator('app-conversation-status')).toHaveText('بانتظار ردك');
  });

  await test.step('a Supervisor links the published report to the other request', async () => {
    await guardian.goto(withoutNote);
    await expect(guardian.locator('app-conversation-status')).toHaveText('بانتظار رد المشرف');
    await page.goto(withoutNote);
    await answers.getByRole('button', { name: 'Link a published report' }).click();
    const send = dialogOf(page).getByRole('button', { name: 'Link the report' });
    await send.click();
    await expect(dialogOf(page)).toContainText('This field is required.');
    await choose(dialogOf(page).locator('#link-report'), /^Report from/);
    await expectNoViolations(page, 'linking a published report');
    await send.click();
    await expect(report(page).getByRole('link')).toHaveAttribute('href', made);
    await expectNoViolations(page, 'report request with a report');

    // It is not offered twice.
    await answers.getByRole('button', { name: 'Link a published report' }).click();
    await dialogOf(page).locator('#link-report').click();
    await expect(page.getByRole('option')).toHaveText('The student has no other published report');
    await page.keyboard.press('Escape');
    await dialogOf(page).getByRole('button', { name: 'Cancel' }).click();
  });

  await test.step('the guardian opens the report from the line', async () => {
    await expect(report(guardian)).toBeVisible();
    await expect(guardian.locator('app-conversation-status')).toHaveText('بانتظار ردك');
    expect(await overflow(guardian)).toBe(0);
    await expectNoViolations(guardian, 'report request with a report, for a guardian');
    await expect(report(guardian).getByRole('button')).toHaveCount(0);
    await report(guardian).getByRole('link').tap();
    await expect(guardian).toHaveURL(/\/my-children\/[\w-]+\/reports\/[\w-]+$/);
    await expect(guardian.getByRole('main')).toContainText(MESSAGE);
    await guardian.goBack();
    await expect(report(guardian)).toBeVisible();
  });

  await test.step('a Supervisor removes the report from the request', async () => {
    await report(page)
      .getByRole('button', { name: /^Remove/ })
      .click();
    await expect(dialogOf(page)).toContainText('The report itself does not change');
    await dialogOf(page).getByRole('button', { name: 'Remove' }).click();
    await expect(report(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Refresh' })).toBeFocused();
    await expect(report(guardian)).toHaveCount(0);
    // The status stays.
    await expect(guardian.locator('app-conversation-status')).toHaveText('بانتظار ردك');
  });

  await test.step('on a phone "Refresh" stays beside the menu, and gets the focus then', async () => {
    await answers.getByRole('button', { name: 'Link a published report' }).click();
    await choose(dialogOf(page).locator('#link-report'), /^Report from/);
    await dialogOf(page).getByRole('button', { name: 'Link the report' }).click();
    await expect(report(page)).toBeVisible();
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 390, height: 844 });
    await report(page)
      .getByRole('button', { name: /^Remove/ })
      .click();
    await dialogOf(page).getByRole('button', { name: 'Remove' }).click();
    await expect(report(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Refresh' })).toBeFocused();
    await expect((await openMore(page)).getByRole('menuitem', { name: 'Audit' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.setViewportSize(size);
  });

  await test.step('the line of a withdrawn report says so, and does not open for the guardian', async () => {
    await page.goto(made);
    await page.getByRole('main').getByRole('button', { name: 'Withdraw', exact: true }).click();
    await (await openedDialog(page)).getByLabel('Reason').fill(`Of another student ${run}`);
    await dialogOf(page).getByRole('button', { name: 'Withdraw the report' }).click();
    await expect(page.locator('.facts app-tag')).toHaveText('Withdrawn');

    await guardian.goto(withNote);
    await expect(report(guardian)).toContainText('سحبت المدرسة هذا التقرير');
    await expect(report(guardian).getByRole('link')).toHaveCount(0);
    await expect(guardian.locator('#reply')).toBeVisible();
    await expectNoViolations(guardian, 'report request with a withdrawn report');
    await page.goto(withNote);
    await expect(report(page)).toContainText('This report was withdrawn');
    await expect(report(page).getByRole('link')).toHaveAttribute('href', made);
  });

  await test.step('nothing is linked or removed while the student is suspended', async () => {
    const student = `/api/v1/students/${studentId}`;
    await ahmed.send('put', `${student}/status`, { status: 'Active' });
    await ahmed.send('post', `${student}/suspension`, { reason: 'Waiting for the family' });
    await page.goto(withNote);
    await expect(page.getByRole('main')).toContainText('The student is suspended');
    await expect(report(page).getByRole('link')).toHaveAttribute('href', made);
    await expect(report(page).getByRole('button')).toHaveCount(0);
    await expect(answers).toHaveCount(0);
    await expectNoViolations(page, 'report request about a suspended student');
  });

  await guardian.context().close();
  await theirs.context().close();
});
