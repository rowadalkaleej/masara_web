import { Browser, Locator, Page } from '@playwright/test';
import {
  ApiAs,
  MOHAMED,
  dayFromNow,
  expect,
  expectNoViolations,
  run,
  signIn,
  test,
  uniqueEmail,
} from '../support';
import { activate, startedDraft, writeWithResponsible } from './iep-support';

const ASKS = `Asks with two words ${run}`;
const GREETS = `Greets by itself ${run}`;
const NAMES = `Names animals ${run}`;

/** A phone in one hand, with a finger and no mouse. */
async function newPhone(browser: Browser, language: 'ar' | 'en' = 'en'): Promise<Page> {
  const context = await browser.newContext({
    locale: 'en-US',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await context.addInitScript((lang) => localStorage.setItem('masara.lang', lang), language);
  return context.newPage();
}

const card = (page: Page, objective: string) =>
  page.locator('app-objective-card').filter({ hasText: objective });
const press = (root: Page | Locator, name: string | RegExp) =>
  root.getByRole('button', { name, exact: typeof name === 'string' }).tap();
/** A text whose parts are apart for the direction they are read in, with marks that nobody sees. */
const shown = (text: string) =>
  new RegExp(text.split(' ').map(escaped).join('[\\s\\u2066-\\u2069]+'));
const escaped = (part: string) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The line above the board. */
const running = (page: Page) =>
  page.getByRole('heading', { name: /^Running since \W*\d\d:\d\d\W*$/ });
const state = (page: Page) => page.locator('app-record-bar .saved');

/** Does something on the board, and waits until the page has saved it by itself. */
async function savedAfter(page: Page, act: () => Promise<void>): Promise<void> {
  const answer = page.waitForResponse((r) => r.url().endsWith('/record') && r.ok());
  await act();
  await answer;
  await expect(state(page)).toHaveText('Saved');
}

/** The card of the student of this run under "My sessions", which other specs fill too. */
async function studentIn(page: Page): Promise<Locator> {
  await page.goto('/iep/sessions');
  const student = page.locator('section.card').filter({
    has: page.locator('h2').filter({ hasText: `RecordSession ${run}` }),
  });
  const more = page.getByRole('button', { name: 'Show more students' });
  await expect(async () => {
    if (!(await student.count()) && (await more.count())) await more.tap({ timeout: 1000 });
    await expect(student).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  return student;
}
const needingAction = (page: Page) =>
  page.locator('app-sessions-needing-action li').filter({ hasText: `RecordSession ${run}` });

/** Starts the next session of the student without a day, and answers with the address of its board. */
async function startNext(page: Page): Promise<string> {
  await (
    await studentIn(page)
  )
    .getByRole('button', { name: /^Start/ })
    .first()
    .tap();
  await expect(running(page)).toBeFocused();
  return new URL(page.url()).pathname;
}

/**
 * Recording a session (masara_docs#89). Mohamed, a Specialist in Riyadh, gives the only session service and is responsible for an
 * objective of each measurement type. A second staff member is on the care team too. No session has a day, so the run can be on any day
 * of the week. Every name is made up.
 */
test('a session is recorded on a phone, also without a connection for a while, and by a Supervisor', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(420_000);
  const { ahmed, head, theirs, studentId, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'RecordSession', email: 'iep-record', discipline: 'IQ', service: 'E2EIEQA' },
  );
  await theirs.context().close();

  // A Rating, a Quantity and a Percent correct objective.
  const iep = `/api/v1/iep/ieps/${iepId}`;
  const rest = { masteryRule: { sessions: 3, consecutive: true }, strategyId: null, pointIds: [] };
  await writeWithResponsible(head, iepId, ASKS, specialistId);
  const greets = await writeWithResponsible(head, iepId, GREETS, specialistId);
  await head.send('put', `${iep}/objectives/${greets}`, {
    objective: {
      ...{ measurementType: 'Quantity', unit: { ar: 'مرات', en: 'times' }, target: 5 },
      ...{ direction: 'HigherIsBetter', trials: null, minimumAttempts: null, priority: 2 },
      ...rest,
    },
  });
  const names = await writeWithResponsible(head, iepId, NAMES, specialistId);
  await head.send('put', `${iep}/objectives/${names}`, {
    objective: {
      ...{ measurementType: 'PercentCorrect', unit: null, target: 80, direction: null },
      ...{ trials: 10, minimumAttempts: 5, priority: 3 },
      ...rest,
    },
  });
  await activate(head, iepId, {
    providerId: specialistId,
    serviceId: service.id,
    endDate: dayFromNow(62),
  });

  const colleagueEmail = uniqueEmail('iep-record-colleague');
  const password = 'Colleague#2026-pass';
  const colleague = await ahmed.createUser(`Colleague ${run}`, colleagueEmail, [
    { roleId: await ahmed.roleId('teacher'), branchId: await ahmed.branchId('RUH') },
  ]);
  await ApiAs.replaceTemporaryPassword(
    request,
    colleagueEmail,
    colleague.temporaryPassword,
    password,
  );
  await head.post(`/api/v1/diagnosis/students/${studentId}/care-team`, { userId: colleague.id });
  const second = await newPhone(browser);
  await signIn(second, colleagueEmail, password);

  const phone = await newPhone(browser);
  await signIn(phone, MOHAMED);

  await test.step('from the start to "Save and complete"', async () => {
    const session = await startNext(phone);
    await expect(phone.locator('app-objective-card')).toHaveCount(3);
    // The first objective has its result and its buttons above the bar, before anybody scrolls.
    const first = phone.locator('app-objective-card').first();
    const lowest = await first
      .locator('.tap, .choice')
      .evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().bottom)));
    const bar = (await phone.locator('app-record-bar').boundingBox())!;
    expect(await phone.evaluate(() => window.scrollY)).toBe(0);
    expect(lowest).toBeLessThanOrEqual(bar.y);
    await savedAfter(phone, async () => {
      await press(card(phone, ASKS), '7');
      await press(card(phone, GREETS), /^\+1/);
      await press(card(phone, GREETS), /^\+1/);
      await press(card(phone, NAMES), 'Correct');
      await press(card(phone, NAMES), 'Correct');
      await press(card(phone, NAMES), 'Wrong');
      await press(card(phone, NAMES), 'Wrong');
      await press(phone, 'Undo');
    });
    const shows = async () => {
      await expect(card(phone, ASKS)).toContainText('7 / 10');
      await expect(card(phone, GREETS)).toContainText(shown('2 times'));
      await expect(card(phone, NAMES)).toContainText(shown('2 of 3 · 66.7%'));
    };
    await shows();
    await phone.reload();
    await shows();
    await expectNoViolations(phone, 'board of a session');

    // For a thumb: large enough, and never wider than the screen.
    for (const button of await phone
      .locator('app-session-board button:visible, app-record-bar button:visible')
      .all()) {
      const box = (await button.boundingBox())!;
      const label = (await button.textContent())!;
      expect.soft(box.height, label).toBeGreaterThanOrEqual(44);
      expect.soft(box.width, label).toBeGreaterThanOrEqual(44);
    }
    const over = await phone.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(over, 'the board is too wide on a phone').toBe(0);

    // A colleague sees that it is a Draft, and nothing of what is in it.
    await second.goto(session);
    await expect(second.getByText('Somebody is recording this session')).toBeVisible();
    await expect(second.getByText(ASKS)).toHaveCount(0);
    await expect(second.getByText('Running')).toHaveCount(0);

    await press(phone, 'Finish session');
    const sheet = phone.getByRole('dialog');
    await expect(sheet).toContainText('3 objectives were worked on');
    await expect(sheet.getByLabel('Held date')).toHaveValue(dayFromNow(0));
    await sheet.getByLabel('Actual minutes').fill('');
    await expect(sheet.locator('.missing')).toContainText('the actual minutes');
    await expectNoViolations(phone, 'sheet to finish a session');
    await press(sheet, 'Sign');
    await press(sheet, 'Sign and finish later');
    await expect(sheet).toHaveCount(0);
    await expect(phone.getByRole('heading', { name: 'Incomplete session' })).toBeFocused();

    // Now the colleague reads the results.
    await second.reload();
    await expect(second.locator('app-session-record-view')).toContainText(shown('2 of 3 · 66.7%'));
    await expect(second.locator('app-record-bar')).toHaveCount(0);

    await phone.goto('/iep/sessions');
    await expect(needingAction(phone)).toContainText('Incomplete');
    await expect(needingAction(phone)).toContainText('Still missing: the actual minutes');
    await expectNoViolations(phone, 'my sessions with one that needs action');
    await phone.goto('/home');
    const task = phone.locator('app-task-row').filter({ hasText: `RecordSession ${run}` });
    await expect(task).toContainText('Complete an incomplete session');
    await task.getByRole('link').tap();
    await expect(phone).toHaveURL(new RegExp(`${session}$`));

    await press(phone, 'Complete what is missing');
    await expect(sheet.getByRole('button', { name: 'Save and complete' })).toHaveCount(0);
    await sheet.getByLabel('Actual minutes').fill('30');
    await press(sheet, 'Save and complete');
    await expect(sheet).toHaveCount(0);
    await expect(phone.getByRole('heading', { name: 'The session is complete' })).toBeFocused();
    await expect(phone.locator('app-session-record-view')).toContainText('30 minutes');
    await phone.goto('/iep/sessions');
    await expect(phone.locator('section.card').first()).toBeVisible();
    await expect(needingAction(phone)).toHaveCount(0);
  });

  await test.step('without a connection for a while', async () => {
    const session = await startNext(phone);
    await savedAfter(phone, () => press(card(phone, GREETS), /^\+1/));
    await phone.context().setOffline(true);
    await press(card(phone, GREETS), /^\+1/);
    await press(card(phone, NAMES), 'Wrong');
    await expect(state(phone)).toHaveText('Not saved yet');
    await expect(phone.locator('app-record-bar')).toContainText('No connection to the service');
    // The student goes on, and so does the board.
    await press(card(phone, GREETS), /^\+1/);
    await expect(card(phone, GREETS)).toContainText(shown('3 times'));
    await savedAfter(phone, () => phone.context().setOffline(false));
    await phone.reload();
    await expect(card(phone, GREETS)).toContainText(shown('3 times'));
    await expect(card(phone, NAMES)).toContainText(shown('0 of 1 · 0%'));
    // The wrong tap was a mistake, which can be mended after the page was opened again.
    await savedAfter(phone, async () => {
      await press(card(phone, NAMES), 'Type the numbers');
      await card(phone, NAMES).getByLabel('Correct answers').fill('٧');
      await card(phone, NAMES).getByLabel('Attempts').fill('10');
      await press(card(phone, NAMES), 'Done');
    });
    await expect(card(phone, NAMES)).toContainText(shown('7 of 10 · 70%'));
    await expectNoViolations(phone, 'board with typed numbers');
    await press(phone, 'Save for later');
    await expect(phone).toHaveURL(/\/iep\/sessions$/);
    await expect(needingAction(phone)).toContainText('Draft');
    await expect(needingAction(phone)).not.toContainText('Running');
    expect(await needingAction(phone).getByRole('link').getAttribute('href')).toBe(session);
  });

  await test.step('a Supervisor records a session of somebody else', async () => {
    await page.goto(`/iep/ieps/${iepId}`);
    const undated = page.locator('app-sessions-card .undated');
    await undated.getByRole('button', { name: /without a day/ }).click();
    await undated.getByRole('link', { name: /Session 3 of/ }).click();
    await expect(page.getByRole('heading', { name: 'Planned session' })).toBeVisible();
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(running(page)).toBeFocused();
    await card(page, ASKS).getByRole('button', { name: '10', exact: true }).click();
    await page.getByRole('button', { name: 'Finish session' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name: 'Sign', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'The session is complete' })).toBeFocused();
    await page.getByRole('link', { name: 'To the IEP' }).click();
    const history = page.locator('app-history-card');
    await expect(history).toContainText('Session started');
    await expect(history).toContainText('Session signed');
    await expect(history).toContainText('from "Draft" to "Complete"');
  });

  await test.step('in Arabic', async () => {
    const arabic = await newPhone(browser, 'ar');
    await signIn(arabic, MOHAMED);
    await arabic.goto('/iep/sessions');
    await needingAction(arabic).getByRole('link').tap();
    await expect(arabic.getByRole('heading', { name: 'محفوظة لوقت لاحق' })).toBeVisible();
    await expectNoViolations(arabic, 'board of a session in Arabic');
    const over = await arabic.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(over, 'the board is too wide on a phone in Arabic').toBe(0);
    await arabic.goto('/iep/sessions');
    await expect(needingAction(arabic)).toContainText('مسودة');
    await expectNoViolations(arabic, 'my sessions in Arabic');
    await arabic.context().close();
  });

  for (const one of [phone, second]) await one.context().close();
});
