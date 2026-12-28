import { Locator, Page } from '@playwright/test';
import { overflow } from '../diagnosis/guardian-support';
import { MOHAMED, expect, expectNoViolations, newSession, run, signIn, test } from '../support';
import { activate, sessionPaths, startedDraft, writeWithResponsible } from './iep-support';
import { card, running, shown } from './session-support';

const ASKS = `Asks for a break ${run}`;
const TIME_ZONE = 'localization.timeZone';
/** A day or two apart at every hour, so that what is set for tomorrow in the first is due in the second. */
const [EARLIEST, LATEST] = ['Pacific/Pago_Pago', 'Pacific/Kiritimati'];

const button = (root: Page | Locator, name: string | RegExp) =>
  root.getByRole('button', { name, exact: typeof name === 'string' });

/** Starts the session of this address, as somebody at a computer. */
async function start(page: Page, session: string): Promise<void> {
  await page.goto(session);
  await button(page, 'Start now').click();
  await expect(running(page)).toBeFocused();
}

/** Records this score on the board that is open, and signs it. */
async function sign(page: Page, score: string): Promise<void> {
  await button(card(page, ASKS), score).click();
  await button(page, 'Finish session').click();
  await button(page.getByRole('dialog'), 'Sign').click();
  await expect(page.getByRole('heading', { name: 'The session is complete' })).toBeFocused();
}

/**
 * Mastery (masara_docs#99). Mohamed, a Specialist in Riyadh, gives the only session service and is responsible for the only
 * objective, whose mastery rule is one session. A new Head Supervisor decides. The follow-up check is a day after the mastery at
 * the earliest, so the branch gets another time zone for a while. Every name is made up.
 */
test('a Supervisor confirms a mastery, reopens the objective and marks it as mastered, and its one follow-up check says that the skill holds', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(300_000);
  const { ahmed, head, theirs, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'Mastery', email: 'iep-mastery', discipline: 'IU', service: 'E2EIEUA' },
  );
  const iep = `/api/v1/iep/ieps/${iepId}`;
  const objectiveId = await writeWithResponsible(head, iepId, ASKS, specialistId);
  await head.send('put', `${iep}/objectives/${objectiveId}`, {
    objective: {
      ...{ measurementType: 'Rating', unit: null, target: 8, direction: null, trials: null },
      ...{ minimumAttempts: null, priority: 1, strategyId: null, pointIds: [] },
      masteryRule: { sessions: 1, consecutive: true },
    },
  });
  const { settings } = await head.get<{ settings: object }>(iep);
  await head.send('put', `${iep}/settings`, { settings: { ...settings, followUpCheckDays: 1 } });
  await activate(head, iepId, { providerId: specialistId, serviceId: service.id });
  const [first, second, third] = await sessionPaths(head, iepId);

  const objective = page.locator('app-objective-item').filter({ hasText: ASKS });
  const status = objective.locator('.marks app-tag').first();
  const question = page.getByRole('dialog');

  await test.step('confirms it once the rule is met', async () => {
    await start(theirs, first);
    await sign(theirs, '9');
    // Who records does not decide.
    await theirs.goto(`/iep/ieps/${iepId}`);
    const his = theirs.locator('app-objective-item').filter({ hasText: ASKS });
    await expect(his).toContainText('The mastery rule is met.');
    await expect(button(his, /^Confirm mastery/)).toHaveCount(0);

    await page.goto(`/iep/ieps/${iepId}`);
    await expect(status).toContainText('Rule met');
    await button(objective, /^Confirm mastery/).click();
    await button(question, 'Confirm mastery').click();
    await expect(status).toHaveText('Mastered');
    await expect(page.getByRole('heading', { name: ASKS })).toBeFocused();
    await expect(objective).toContainText('Mastery confirmed by');
    await expect(objective).toContainText('Check again on');
    await expect(objective.locator('app-objective-progress')).not.toContainText('%');
    await expect(
      page.locator('.goal').filter({ hasText: ASKS }).locator('app-progress-average app-tag'),
    ).toHaveText('Mastered');
    await expectNoViolations(page, 'Mastered objective');
  });

  await test.step('reopens it', async () => {
    await button(objective, /^Reopen/).click();
    await expect(question).toContainText('only new sessions count');
    await button(question, 'Reopen').click();
    await expect(status).toHaveText('In progress');
    await expect(objective).not.toContainText('Mastery confirmed by');
  });

  const riyadh = await ahmed.branchId('RUH');
  const setting = `${TIME_ZONE}/branches/${riyadh}`;
  try {
    await test.step('marks it as mastered with a reason', async () => {
      await ahmed.setSetting(setting, EARLIEST);
      await button(objective, /^Mark as mastered/).click();
      const send = button(objective.locator('form'), 'Mark as mastered');
      await send.click();
      await expect(objective).toContainText('This field is required.');
      await objective.locator(`#reason-${objectiveId}`).fill('Does it at home every day');
      await expectNoViolations(page, 'reason of a mastery');
      await send.click();
      await expect(status).toHaveText('Mastered');
      await expect(objective).toContainText('Does it at home every day');
      await expect(objective).toContainText('Check again on');
    });

    await test.step('the check is recorded in a normal session', async () => {
      await ahmed.setSetting(setting, LATEST);
      await page.reload();
      await expect(objective).toContainText('Follow-up check due');

      // It waits for who is responsible, on their home page: here on a phone.
      const size = theirs.viewportSize()!;
      await theirs.setViewportSize({ width: 360, height: 740 });
      await theirs.goto('/home');
      const waits = theirs.locator('app-task-row').filter({ hasText: ASKS });
      await expect(waits).toContainText('Follow-up check of an objective due');
      await expect(waits).toContainText('Since');
      expect(await overflow(theirs)).toBeLessThanOrEqual(0);
      await expectNoViolations(theirs, 'home page with a follow-up check');
      await waits.getByRole('link').click();
      await expect(theirs).toHaveURL(new RegExp(`/iep/ieps/${iepId}#`));
      await expect(theirs.getByRole('heading', { name: ASKS })).toBeFocused();
      await theirs.setViewportSize(size);

      await start(theirs, second);
      await expect(card(theirs, ASKS)).toContainText('Follow-up check: does the skill still hold?');
      await expectNoViolations(theirs, 'board with a follow-up check');
      await sign(theirs, '9');
      await theirs.goto('/home');
      await expect(theirs.locator('app-home-queue')).toBeVisible();
      await expect(waits).toHaveCount(0);

      await page.reload();
      const check = objective.locator('app-follow-up-check');
      await expect(check).toContainText('Still holding');
      await expect(check).toContainText(shown('9 / 10'));
      await expect(status).toHaveText('Mastered');
      await button(objective, /^Results over time/).click();
      await expect(question.locator('.point[role=img] circle')).toHaveCount(1);
      await expect(question.locator('.point[role=img] polygon')).toHaveCount(1);
      await expectNoViolations(page, 'chart with a follow-up check');
      await button(question, 'Close').click();
      await expect(question).toHaveCount(0);

      // There is one check only.
      await start(theirs, third);
      await expect(theirs.getByRole('heading', { name: 'No longer recorded' })).toBeVisible();
      await expect(card(theirs, ASKS)).toHaveCount(0);
      // A teacher has one running session at a time, so one left here would block the tests after this one.
      await button(theirs, 'Undo start').click();
      await expect(running(theirs)).toHaveCount(0);
    });

    await test.step('in Arabic', async () => {
      const arabic = await newSession(browser, 'ar');
      await signIn(arabic, MOHAMED);
      await arabic.goto(`/iep/ieps/${iepId}`);
      await expect(arabic.locator('app-follow-up-check')).toContainText('المهارة ما زالت ثابتة');
      await expectNoViolations(arabic, 'Mastered objective in Arabic');
      await arabic.context().close();
    });
  } finally {
    await ahmed.removeSetting(setting);
  }

  const history = page.locator('app-history-card');
  await expect(history).toContainText('Objective mastered');
  await expect(history).toContainText('Objective reopened');
  await expect(history).toContainText('Day of the follow-up check');
  await theirs.context().close();
});
