import { Page } from '@playwright/test';
import {
  ApiAs,
  HESSA,
  MOHAMED,
  MOHAMED_NAME,
  choose,
  expect,
  expectNoViolations,
  newSession,
  openedDialog,
  run,
  searchIn,
  signIn,
  test,
} from '../support';
import { activate, cancelIep, shown, startedDraft } from './iep-support';
import { newPhone } from './session-support';

const ABOUT = 'ClassSchedule';

interface Week {
  schedule: { startDate: string; state: string };
  days: { date: string; isSchoolDay: boolean; dayOffNameAr: string | null }[];
}

const after = (day: string, days: number): string =>
  new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);

const dayPart = (day: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(day));
const weekday = (day: string): string => dayPart(day, { weekday: 'long' });
/** A day in the words of the page, "Sunday 8 March", whatever stands between them. */
const inWords = (day: string): string =>
  `${weekday(day)}\\W+${dayPart(day, { day: 'numeric', month: 'long' })}`;

/**
 * Two weeks of this run, one after the other, with three free school days in the first and four in the second, which copies it. What is
 * approved stays approved, so each run needs weeks of its own: they start at one that moves on every second, from 2040 to 2094, and
 * pass over those that an earlier run has used.
 */
async function freeWeeks(head: ApiAs, branchId: string, teacherId: string) {
  const first = Math.floor(parseInt(run, 36) / 1000) % 2_800;
  const base = `/api/v1/iep/branches/${branchId}`;
  /** The free school days, when nobody has planned the week. */
  const freeDays = async (day: string) => {
    const { schedule, days } = await head.get<Week>(`${base}/class-schedule?week=${day}`);
    const absences = await head.get<unknown[]>(
      `${base}/absences?teacherId=${teacherId}&from=${days[0].date}&to=${days.at(-1)!.date}`,
    );
    const free = days.filter((d) => d.isSchoolDay && !d.dayOffNameAr).map((d) => d.date);
    const isUnused = schedule.state === 'None' && !absences.length;
    return { start: schedule.startDate, free: isUnused ? free : [] };
  };
  for (let i = 0; i < 20; i++) {
    const day = after('2040-01-04', 7 * (first + i));
    const { start, free } = await freeDays(day);
    const next = await freeDays(after(day, 7));
    const [absent, copied] = [after(free[0] ?? day, 7), after(free[1] ?? day, 7)];
    if (
      free.length >= 3 &&
      next.free.length >= 4 &&
      next.free.includes(absent) &&
      next.free.includes(copied)
    ) {
      return {
        week: { start, day: free[0], other: free[1], absent: free[2] },
        /** `free` has at least three days beside the absence. */
        next: { start: next.start, absent, copied, free: next.free.filter((d) => d !== absent) },
      };
    }
  }
  throw new Error('None of twenty weeks is free.');
}

const register = (page: Page) => page.getByRole('row').filter({ hasText: `${ABOUT} ${run}` });
const cell = (page: Page, day: string) =>
  register(page).getByRole('button', { name: new RegExp(`^Place a session:.*${inWords(day)}$`) });

/**
 * Build and approve a Class Schedule. Hessa, a Supervisor of Riyadh, plans two sessions of a student whom Mohamed, a Specialist there,
 * sees twice a week, and copies that week to the next one. A new Head Supervisor has made the IEP. Every name here is made up.
 */
test('a Supervisor plans a week, orders the day of a teacher and approves it, and builds the next one from it; the specialist is told once and finds nothing before', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(360_000);
  const { head, theirs, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: ABOUT, email: 'class-schedule', discipline: 'CS', service: 'E2ECSHA' },
  );
  const riyadh = await head.branchId('RUH');
  const { week, next } = await freeWeeks(head, riyadh, specialistId);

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
  for (const startDate of [week.absent, next.absent]) {
    await asHessa.post(`/api/v1/branches/${riyadh}/time-off`, {
      teacherId: specialistId,
      startDate,
    });
  }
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
  /** The days of the sessions in a week, as the readers of the IEP find them. */
  const daysOnTheIep = async (ofWeek = week.day) => {
    const { days } = await asMohamed.get<{ days: { date: string; sessions: unknown[] }[] }>(
      `${iep}/sessions?week=${ofWeek}`,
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
  await dialog.getByRole('button', { name: new RegExp(weekday(week.other)) }).click();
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

  // The next week is copied from this one. Mohamed is absent on one of the two days, so one session is left.
  await hessa.goto(`/iep/class-schedule?week=${next.start}&grade=none`);
  await hessa.getByRole('button', { name: 'Copy the previous week' }).click();
  await expect(hessa.locator('app-planned-count')).toHaveText(
    /Got a day: 1 session\.\s+Still without a day this week: 1 session\./,
  );
  await expect(hessa.locator('app-schedule-state')).toHaveText('Draft');
  await expect(placed).toHaveCount(1);
  await expectNoViolations(hessa, 'a copied week');
  const chooseDays = hessa.getByRole('button', { name: 'Choose the remaining days' });
  await expect(chooseDays).toBeFocused();

  // The copy has the day and the Room of the week before. It is taken out, so that two are left.
  await placed.click();
  await expect(
    dialog.getByRole('button', { name: new RegExp(weekday(next.copied)) }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.locator('#place-room')).toContainText(room);
  await dialog.getByRole('button', { name: 'Remove from the week' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(hessa.locator('.next-step')).toContainText('2 sessions');

  // One at a time: the first takes the suggested day, the lightest and earliest one, and the second another day.
  const [suggested, , another] = next.free;
  await chooseDays.click();
  await expect(dialog).toContainText('1 of 2');
  await expect(dialog).toContainText(new RegExp(`Suggested day: \\W*${inWords(suggested)}`));
  await expectNoViolations(hessa, 'the remaining days');
  await dialog.getByRole('button', { name: 'Accept this day' }).click();
  await expect(dialog).toContainText('2 of 2');
  await expect(dialog.getByRole('heading', { level: 3 })).toBeFocused();
  await dialog.getByRole('button', { name: 'Another day' }).click();
  await expect(dialog.getByRole('button', { name: /Teacher absent/ })).toBeDisabled();
  await dialog.getByRole('button', { name: new RegExp(weekday(another)) }).click();
  await expect(dialog).toContainText('Got a day: 2 sessions.');
  await expect(dialog).toContainText('Nothing is left to place for this week.');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await daysOnTheIep(next.start)).toEqual([]);

  const approve = hessa.getByRole('button', { name: 'Approve the week' });
  await expect(approve).toBeFocused();
  await approve.click();
  await dialog.getByRole('button', { name: 'Approve the week' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(hessa.locator('app-schedule-state')).toHaveText('Approved');
  await expect(hessa.locator('.next-step')).toHaveCount(0);
  expect((await daysOnTheIep(next.start)).sort()).toEqual([suggested, another]);
  expect((await daysOnTheIep()).sort()).toEqual([week.day, week.other]);

  // The specialist will be absent on one of these days. What that breaks is there at once.
  const waiting = hessa.locator('app-rescheduling-card li').filter({ hasText: `${ABOUT} ${run}` });
  await expect(waiting).toHaveCount(0);
  await hessa.getByRole('button', { name: 'Absence or day off' }).click();
  await openedDialog(hessa);
  await dialog.getByRole('radio', { name: 'A teacher or specialist (absence)' }).check();
  await searchIn(dialog.getByRole('combobox', { name: 'Teacher or specialist' }), MOHAMED_NAME);
  await hessa.getByRole('option', { name: MOHAMED_NAME, exact: true }).click();
  await dialog.getByLabel('First day').fill(another);
  await expectNoViolations(hessa, 'an absence from the Class Schedule');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(waiting).toHaveCount(1);
  await expect(waiting).toContainText('absent');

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
