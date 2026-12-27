import { Page } from '@playwright/test';
import {
  ApiAs,
  HESSA,
  MOHAMED,
  choose,
  expect,
  expectNoViolations,
  newSession,
  run,
  signIn,
  test,
} from '../support';
import { activate, cancelIep, shown, startedDraft } from './iep-support';
import { newPhone } from './session-support';

const ABOUT = 'ClassSchedule';

interface Week {
  schedule: { startDate: string; state: string };
  days: { date: string; isSchoolDay: boolean; dayOffName: string | null }[];
}

const after = (day: string, days: number): string =>
  new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);

/** A day in the words of the page, "Sunday 8 March", whatever stands between them. */
function inWords(day: string): string {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(day));
  return `${part({ weekday: 'long' })}\\W+${part({ day: 'numeric', month: 'long' })}`;
}

/**
 * A week of this run with three free school days. What is approved stays approved, so each run needs a week of its own: they start at
 * one that moves on every second, from 2040 to 2094, and pass over those that an earlier run has used.
 */
async function freeWeek(head: ApiAs, branchId: string, teacherId: string) {
  const first = Math.floor(parseInt(run, 36) / 1000) % 2_800;
  for (let i = 0; i < 20; i++) {
    const day = after('2040-01-04', 7 * (first + i));
    const base = `/api/v1/iep/branches/${branchId}`;
    const { schedule, days } = await head.get<Week>(`${base}/class-schedule?week=${day}`);
    const absences = await head.get<unknown[]>(
      `${base}/absences?teacherId=${teacherId}&from=${days[0].date}&to=${days.at(-1)!.date}`,
    );
    const free = days.filter((d) => d.isSchoolDay && !d.dayOffName).map((d) => d.date);
    if (schedule.state === 'None' && !absences.length && free.length >= 3) {
      return { start: schedule.startDate, day: free[0], other: free[1], absent: free[2] };
    }
  }
  throw new Error('None of twenty weeks is free.');
}

const register = (page: Page) => page.getByRole('row').filter({ hasText: `${ABOUT} ${run}` });
const cell = (page: Page, day: string) =>
  register(page).getByRole('button', { name: new RegExp(`^Place a session:.*${inWords(day)}$`) });

/**
 * The Class Schedule (masara_docs#93). Hessa, a Supervisor of Riyadh, plans two sessions of a student whom Mohamed, a Specialist there,
 * sees twice a week. A new Head Supervisor has made the IEP. Every name here is made up.
 */
test('a Supervisor plans a week, orders the day of a teacher and approves it; the specialist is told once and finds nothing before', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(300_000);
  const { head, theirs, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: ABOUT, email: 'class-schedule', discipline: 'CS', service: 'E2ECSHA' },
  );
  const riyadh = await head.branchId('RUH');
  const week = await freeWeek(head, riyadh, specialistId);

  // Four sessions are enough, however far away the week is.
  const iep = `/api/v1/iep/ieps/${iepId}`;
  const { services } = await head.post<{ services: { sessionServices: { id: string }[] } }>(
    `${iep}/session-services`,
    { serviceId: service.id, providerId: specialistId, mode: 'Individual' },
  );
  const total = `${iep}/session-services/${services.sessionServices[0].id}/total`;
  await head.send('put', total, { totalSessions: 4 });
  await activate(head, iepId, {
    providerId: specialistId,
    serviceId: service.id,
    endDate: after(week.start, 30),
  });

  const asHessa = await ApiAs.signIn(request, HESSA);
  const room = `Schedule room ${run}`;
  await asHessa.post(`/api/v1/iep/branches/${riyadh}/rooms`, { name: room });
  await asHessa.post(`/api/v1/branches/${riyadh}/time-off`, {
    teacherId: specialistId,
    startDate: week.absent,
  });
  const asMohamed = await ApiAs.signIn(request, MOHAMED);
  /** What Mohamed was told about this week. */
  const told = async (key: string) => {
    const { page: found } = await asMohamed.get<{
      page: { items: { templateKey: string; link: string | null }[] };
    }>('/api/v1/notifications/me?page=1&pageSize=50');
    return found.items.filter(
      (n) => n.templateKey === key && n.link === `/iep/sessions?week=${week.start}`,
    ).length;
  };
  /** The days of the sessions in this week, as the readers of the IEP find them. */
  const daysOnTheIep = async () => {
    const { days } = await asMohamed.get<{ days: { date: string; sessions: unknown[] }[] }>(
      `${iep}/sessions?week=${week.day}`,
    );
    return days.flatMap((d) => d.sessions.map(() => d.date));
  };

  const hessa = await newSession(browser);
  await signIn(hessa, HESSA);
  await hessa.getByRole('link', { name: 'Class Schedule' }).click();
  await expect(hessa.getByRole('heading', { level: 1 })).toHaveText('Class Schedule');
  const address = `/iep/class-schedule?week=${week.start}&grade=none`;
  await hessa.goto(address);
  await expect(register(hessa)).toContainText('2 left');
  await expect(hessa.locator('app-schedule-state')).toHaveText('Not started');

  // A day that cannot be used says why.
  const dialog = hessa.getByRole('dialog');
  await cell(hessa, week.absent).click();
  const offered = dialog.getByRole('button', { name: service.nameEn });
  await expect(offered).toBeDisabled();
  await expect(offered).toContainText('Teacher absent');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);

  // One tap for each session. Both go on the same day.
  const placed = register(hessa).locator('.session');
  for (const [at, left] of ['1 left', 'Complete'].entries()) {
    await cell(hessa, week.day).click();
    await expect(offered).toBeEnabled();
    await offered.click();
    await expect(dialog).toHaveCount(0);
    await expect(placed).toHaveCount(at + 1);
    await expect(register(hessa)).toContainText(left);
  }
  await expect(hessa.locator('app-schedule-state')).toHaveText('Draft');
  await expectNoViolations(hessa, 'the register of a week');

  // Everything else of a session comes on a tap.
  await placed.first().click();
  await expect(dialog.getByRole('button', { name: /Teacher absent/ })).toBeDisabled();
  await expectNoViolations(hessa, 'a placed session');
  await choose(dialog.locator('#place-room'), room);
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(placed.first()).toBeFocused();

  // The same week by teacher, with the order of the day.
  await hessa.getByRole('radio', { name: 'Teachers' }).click();
  await choose(hessa.locator('#schedule-teacher'), /Mohamed/);
  await hessa.getByRole('button', { name: /^Mohamed.*2 sessions/ }).click();
  const list = dialog.getByRole('listitem');
  await expect(list).toHaveCount(2);
  await expect(list.first()).toContainText(room);
  const saved = hessa.waitForResponse((r) => r.url().endsWith('/class-schedule/order') && r.ok());
  await list
    .last()
    .getByRole('button', { name: /^Move up/ })
    .click();
  await expect(list.last()).toContainText(room);
  await saved;
  await expectNoViolations(hessa, 'the day of a teacher');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await hessa.reload();
  await expect(hessa).toHaveURL(/by=teacher/);
  await hessa.getByRole('button', { name: /^Mohamed.*2 sessions/ }).click();
  await expect(list.last()).toContainText(room);
  await dialog.getByRole('button', { name: 'Close' }).click();

  // Until the approval nobody else finds any of it.
  await theirs.goto('/iep/class-schedule');
  await expect(theirs).toHaveURL(/\/forbidden$/);
  expect(await daysOnTheIep()).toEqual([]);
  expect(await told('iep.class_schedule_approved')).toBe(0);

  await hessa.getByRole('button', { name: 'Approve the week' }).click();
  await expect(dialog).toContainText('2 sessions with 1 teacher in this week.');
  await expectNoViolations(hessa, 'the approval of a week');
  await dialog.getByRole('button', { name: 'Approve the week' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(hessa.locator('app-schedule-state')).toHaveText('Approved');
  await expect(hessa.getByText('Approved by')).toContainText('Hessa');
  await expect(hessa.getByRole('button', { name: 'Approve the week' })).toHaveCount(0);

  await expect.poll(() => told('iep.class_schedule_approved'), { timeout: 60_000 }).toBe(1);
  expect(await daysOnTheIep()).toEqual([week.day, week.day]);
  // The address of the message shows the specialist their own week.
  await theirs.goto(`/iep/sessions?week=${week.start}`);
  await expect(theirs).toHaveURL(new RegExp(`/iep/my-week\\?week=${week.start}$`));
  const own = theirs.locator('app-my-week .session').filter({ hasText: `${ABOUT} ${run}` });
  await expect(own).toHaveCount(2);
  await expect(own.last()).toContainText(room);
  await expectNoViolations(theirs, 'the week of a teacher');
  await theirs.goto(`/iep/ieps/${iepId}`);
  await expect(theirs.locator('app-history-card')).toContainText(shown(week.day));

  // A change counts at once, and is in the log.
  await hessa.goto(address);
  await placed.first().click();
  await expect(dialog).toContainText('a change counts at once');
  await dialog
    .getByRole('button', { name: new RegExp(inWords(week.other).split('\\W+')[0]) })
    .click();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect((await daysOnTheIep()).sort()).toEqual([week.day, week.other]);
  await hessa.getByRole('button', { name: 'Changes' }).click();
  await expect(dialog.getByRole('listitem')).toHaveCount(1);
  await expect(dialog).toContainText('Moved from');
  await expect(dialog).toContainText('Hessa');
  await expectNoViolations(hessa, 'the changes of a week');
  await expect.poll(() => told('iep.class_schedule_changed'), { timeout: 60_000 }).toBe(1);
  expect(await told('iep.class_schedule_approved')).toBe(1);

  // In Arabic, on a phone. The table scrolls, and the page does not.
  const phone = await newPhone(browser, 'ar');
  await signIn(phone, HESSA);
  await phone.goto(address);
  await expect(phone.getByRole('heading', { level: 1 })).toHaveText('الجدول الأسبوعي للجلسات');
  const row = phone.getByRole('row').filter({ hasText: `اختبار ${ABOUT} ${run}` });
  await expect(row).toContainText('مكتمل');
  await expect(row.locator('.session')).toHaveCount(2);
  await expectNoViolations(phone, 'the register in Arabic on a phone');
  const over = await phone.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(over, 'the page is too wide on a phone').toBe(0);

  // The student would stand in the weeks of every later run.
  await cancelIep(head, iepId);
  for (const one of [theirs, hessa, phone]) await one.context().close();
});
