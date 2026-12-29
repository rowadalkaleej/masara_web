import { guardianOf, overflow, signInAsGuardian } from '../diagnosis/guardian-support';
import { expect, expectNoViolations, openLive, run, test } from '../support';
import { activate, startedDraft, writeWithResponsible } from './iep-support';
import { newPhone } from './session-support';

const ASKS = `Asks for a break ${run}`;
const TO_DO = `Let him ask before he leaves the table ${run}`;
const TITLE = `This week at home ${run}`;
const NOTE = `طلب مرتين على العشاء ${run}`;

/**
 * An activity request. A new Head Supervisor asks the father of a student with an Active IEP for an activity of its family role, and
 * he marks it done on a phone in Arabic. Every name is made up.
 */
test('a guardian marks an activity done with a note on a phone, and the Supervisor sees it in the conversation', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(300_000);
  const { ahmed, head, theirs, studentId, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'ActivityDone', email: 'iep-activity', discipline: 'AQ', service: 'E2EIEAQ' },
  );
  await theirs.context().close();
  const father = await guardianOf(request, ahmed, studentId, 'iep-activity-father', 161);
  const iep = `/api/v1/iep/ieps/${iepId}`;
  const objectiveId = await writeWithResponsible(head, iepId, ASKS, specialistId);
  await head.post(`${iep}/sections`, { section: 'FamilyRole' });
  await head.post(`${iep}/family-role/practices`, {
    objectiveId,
    instruction: { ar: TO_DO, en: TO_DO },
  });
  await activate(head, iepId, { providerId: specialistId, serviceId: service.id });

  const activity = page.locator('app-activity-item').filter({ hasText: TO_DO });
  await test.step('the Supervisor sends the request', async () => {
    await page.goto(`/conversations/activity-request?studentId=${studentId}`);
    await page.locator('#request-title').fill(TITLE);
    await page.getByRole('checkbox', { name: ASKS }).check();
    await page.getByRole('button', { name: 'Send request' }).click();
    await expect(page).toHaveURL(/\/conversations\/[0-9a-f-]{36}$/);
    await expect(activity).toBeVisible();
    await expect(activity).not.toContainText('Done by');
  });
  const conversation = new URL(page.url()).pathname;
  await openLive(page, conversation);

  const phone = await newPhone(browser, 'ar');
  await test.step('the guardian marks it done, with a note', async () => {
    await signInAsGuardian(phone, father);
    await phone.goto(conversation);
    const asked = phone.locator('app-activity-item').filter({ hasText: TO_DO });
    await asked.getByRole('button', { name: 'تم', exact: true }).tap();
    await asked.getByLabel('ملاحظة (اختياري)').fill(NOTE);
    expect(await overflow(phone)).toBe(0);
    await expectNoViolations(phone, 'marking an activity done on a phone');
    await asked.getByRole('button', { name: 'تأكيد الإنجاز' }).tap();
    await expect(asked).toContainText('أنجزه');
    await expect(asked).toContainText(NOTE);
    expect(await overflow(phone)).toBe(0);
    await expectNoViolations(phone, 'activity that is done, on a phone');
  });

  await test.step('the Supervisor sees it, at the activity and as a line', async () => {
    // The page was open before the mark, and is not loaded again.
    await expect(activity).toContainText('Done by');
    await expect(activity).toContainText(NOTE);
    const line = page.locator('app-conversation-line');
    await expect(line).toContainText('marked done');
    await expect(line).toContainText(NOTE);
    // Only a guardian marks one, or takes the mark off.
    await expect(activity.getByRole('button')).toHaveCount(0);
    await expectNoViolations(page, 'activity request with a done mark');
  });

  await phone.context().close();
});
