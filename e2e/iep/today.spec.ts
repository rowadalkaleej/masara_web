import { Page } from '@playwright/test';
import {
  ApiAs,
  HESSA,
  MOHAMED,
  dayFromNow,
  expect,
  expectNoViolations,
  newSession,
  run,
  signIn,
  test,
  uniqueEmail,
} from '../support';
import { activate, cancelIep, startedDraft } from './iep-support';
import { newPhone, press, running } from './session-support';

const FIRST = 'TodayZebra';
const SECOND = 'TodayApple';
const PASSWORD = 'Today#2026-pass';

interface Calendar {
  schoolDays: string[];
  version: number;
}

/** The ids of the first sessions of the only service. None of them has a day. */
async function sessionsOf(head: ApiAs, iepId: string): Promise<string[]> {
  const iep = `/api/v1/iep/ieps/${iepId}`;
  const { services } = await head.get<{ services: { id: string }[] }>(`${iep}/sessions`);
  const { items } = await head.get<{ items: { id: string }[] }>(
    `${iep}/session-services/${services[0].id}/sessions/undated`,
  );
  return items.map(({ id }) => id);
}

/** The lines of this run in the Today list. */
const rows = (page: Page) => page.locator('app-today li button').filter({ hasText: run });
const row = (page: Page, about: string) => rows(page).filter({ hasText: `${about} ${run}` });
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/**
 * The day of a teacher (masara_docs#95), on a phone. Mohamed, a Specialist in Riyadh, has a session with each of two students today. A
 * substitute holds another session of the first student. Every name is made up.
 */
test('a teacher runs the day: the order of the list, a blocked start with its reason, and the session that fills the screen', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(420_000);
  const first = await startedDraft(
    { page, request, browser },
    { about: FIRST, email: 'iep-today-first', discipline: 'TZ', service: 'E2ETZA' },
  );
  const other = await newSession(browser);
  const second = await startedDraft(
    { page: other, request, browser },
    { about: SECOND, email: 'iep-today-second', discipline: 'TP', service: 'E2ETPA' },
  );
  for (const one of [first.theirs, second.theirs, other]) await one.context().close();
  const { ahmed, head, specialistId } = first;
  for (const { iepId, service } of [first, second]) {
    await activate(head, iepId, {
      providerId: specialistId,
      serviceId: service.id,
      endDate: dayFromNow(62),
    });
  }

  const substituteEmail = uniqueEmail('iep-today-substitute');
  const riyadh = await ahmed.branchId('RUH');
  const { id: userId, temporaryPassword } = await ahmed.createUser(
    `Substitute ${run}`,
    substituteEmail,
    [{ roleId: await ahmed.roleId('teacher'), branchId: riyadh }],
  );
  await ApiAs.replaceTemporaryPassword(request, substituteEmail, temporaryPassword, PASSWORD);
  await head.post(`/api/v1/diagnosis/students/${first.studentId}/care-team`, { userId });
  const substitute = await ApiAs.signIn(request, substituteEmail, PASSWORD);

  // The run can be on any day of the week, so today is a school day until the end of it.
  const hessa = await ApiAs.signIn(request, HESSA);
  const calendar = `/api/v1/education/branches/${riyadh}/calendar-settings`;
  const { schoolDays } = await hessa.get<Calendar>(calendar);
  const setSchoolDays = (days: string[]) => hessa.send('put', `${calendar}/school-days`, { days });
  const today = dayFromNow(0);
  const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' })
    .format(new Date(today))
    .toLowerCase();
  const isAdded = !schoolDays.includes(weekday);
  if (isAdded) await setSchoolDays([...schoolDays, weekday]);

  try {
    const [ofFirst, bySubstitute] = await sessionsOf(head, first.iepId);
    const [ofSecond] = await sessionsOf(head, second.iepId);
    const session = (id: string) => `/api/v1/iep/sessions/${id}`;
    // Each new one goes to the end of the day, so the order is not that of the names.
    for (const id of [ofFirst, ofSecond]) {
      await head.send('put', `${session(id)}/planned-date`, { plannedDate: today });
    }
    await head.send('put', `${session(bySubstitute)}/substitute`, { userId });

    const phone = await newPhone(browser);
    await signIn(phone, MOHAMED);
    const sheet = phone.getByRole('dialog');

    await test.step('the home page begins with the list, in the order of the day', async () => {
      await expect(phone).toHaveURL(/\/home$/);
      await expect(rows(phone)).toHaveText([new RegExp(FIRST), new RegExp(SECOND)]);
      await expect(phone.getByRole('heading', { name: /^\d+ sessions left$/ })).toBeVisible();
      const list = (await phone.locator('app-today').boundingBox())!;
      const tasks = (await phone.getByRole('heading', { name: /What needs me/ }).boundingBox())!;
      expect(list.y + list.height).toBeLessThanOrEqual(tasks.y);
      // Only the names: the rest comes on a tap.
      await expect(row(phone, FIRST)).not.toContainText(/minutes|Room/);
      await expectNoViolations(phone, 'home page with the Today list');
      expect(await overflow(phone)).toBe(0);
    });

    await test.step('a start is blocked while the student is in another running session', async () => {
      await row(phone, FIRST).tap();
      await expect(sheet).toContainText('45 minutes');
      await expect(sheet).toContainText('No Room');
      await expectNoViolations(phone, 'details of a session of today');
      await substitute.send('post', `${session(bySubstitute)}/start`, null);
      await press(sheet, 'Start now');
      await expect(sheet.getByRole('alert')).toContainText(
        'The student is in another running session now',
      );
      // Neither which session that is, nor another try before it is saved.
      await expect(sheet.getByRole('alert').getByRole('link')).toHaveCount(0);
      await expect(sheet.getByRole('button', { name: 'Start now' })).toHaveCount(0);
      await press(sheet, 'Close');
      await expect(sheet).toHaveCount(0);

      // It is last now, with the reason.
      await expect(phone.getByRole('heading', { name: 'Busy now' })).toBeVisible();
      await expect(rows(phone)).toHaveText([new RegExp(SECOND), new RegExp(FIRST)]);
      await expect(row(phone, FIRST)).toContainText('The student is in another running session');
      await expectNoViolations(phone, 'Today list with a student who is busy');
    });

    await test.step('once the other one is over, the same start succeeds and the session fills the screen', async () => {
      await substitute.send('post', `${session(bySubstitute)}/undo-start`, null);
      await row(phone, FIRST).tap();
      await press(sheet, 'Start now');
      await expect(running(phone)).toBeFocused();
      await expect(phone.getByRole('heading', { level: 1 })).toContainText(`${FIRST} ${run}`);
      await expect(phone.getByRole('main').getByRole('link')).toHaveCount(1);
      await expect(phone.getByRole('main').getByRole('button')).toHaveCount(0);
      // Its one button is on the screen before anybody scrolls, and the menu stays in reach.
      const record = (await phone
        .getByRole('link', { name: 'Record', exact: true })
        .boundingBox())!;
      expect(record.y + record.height).toBeLessThanOrEqual(844);
      expect(record.height).toBeGreaterThanOrEqual(44);
      await expect(phone.locator('#nav-toggle')).toBeVisible();
      await expectNoViolations(phone, 'a session that runs');
      expect(await overflow(phone)).toBe(0);

      // Wherever they look at their day.
      for (const path of ['/iep/today', '/iep/sessions', '/home']) {
        await phone.goto(path);
        await expect(running(phone)).toBeVisible();
        await expect(rows(phone)).toHaveCount(0);
      }
    });

    await test.step('its board opens from there, and the day goes on once it is saved', async () => {
      await phone.getByRole('link', { name: 'Record', exact: true }).tap();
      await expect(phone).toHaveURL(new RegExp(`/iep/sessions/${ofFirst}$`));
      await expect(phone.locator('app-session-board')).toBeVisible();
      await press(phone, 'Save for later');
      await expect(phone).toHaveURL(/\/iep\/sessions$/);
      await expect(running(phone)).toHaveCount(0);

      await phone.goto('/iep/today');
      await expect(rows(phone)).toHaveText([new RegExp(SECOND)]);
      await row(phone, SECOND).tap();
      await press(sheet, 'Not held');
      await sheet.getByRole('radio', { name: 'The student was absent' }).check();
      await press(sheet, 'Mark as not held');
      await expect(sheet).toHaveCount(0);
      await expect(rows(phone)).toHaveCount(0);
      const done = phone.locator('app-today details');
      await expect(done.getByText(`${SECOND} ${run}`)).toBeHidden();
      await done.getByText(/^Done today: \d+$/).tap();
      await expect(done.getByText(`${SECOND} ${run}`)).toBeVisible();
    });

    await test.step('the week has both, whatever became of them', async () => {
      await phone.getByRole('link', { name: 'My week' }).tap();
      const day = phone.locator('app-my-week .day.today');
      await expect(day.locator('.session').filter({ hasText: `${FIRST} ${run}` })).toContainText(
        'Draft',
      );
      await expect(day.locator('.session').filter({ hasText: `${SECOND} ${run}` })).toContainText(
        'Not held',
      );
      await expectNoViolations(phone, 'the week of a teacher on a phone');
      expect(await overflow(phone)).toBe(0);
    });

    await test.step('in Arabic', async () => {
      const arabic = await newPhone(browser, 'ar');
      await signIn(arabic, MOHAMED);
      for (const [path, title] of [
        ['/iep/today', 'اليوم'],
        ['/iep/my-week', 'أسبوعي'],
      ]) {
        await arabic.goto(path);
        await expect(arabic.getByRole('heading', { level: 1 })).toHaveText(title);
        await expect(arabic.locator('.card').first()).toBeVisible();
        await expectNoViolations(arabic, `${path} in Arabic`);
        expect(await overflow(arabic)).toBe(0);
      }
      await arabic.context().close();
    });
    await phone.context().close();
  } finally {
    // The sessions would stand in the day of every later run.
    for (const { iepId } of [first, second]) await cancelIep(head, iepId);
    if (isAdded) await setSchoolDays(schoolDays);
  }
});
