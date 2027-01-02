import { Page } from '@playwright/test';
import {
  ApiAs,
  MOHAMED,
  dayFromNow,
  expect,
  expectNoViolations,
  fillDate,
  newSession,
  run,
  signIn,
  test,
} from '../support';
import { activate, shown, startedDraft } from './iep-support';

interface Week {
  startDate: string;
  endDate: string;
  days: { date: string; isSchoolDay: boolean; dayOffNameAr: string | null }[];
}

/** This many days after a day like `2026-03-08`. */
const after = (day: string, days: number): string =>
  new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * Two school days of the first week after this one that has them, from the calendar of the branch: the run can be on any day of
 * the week, and another spec can have given the branch a day off. `turns` is how many weeks later it is, and `noSchool` the day
 * after its last school day, a Friday in a branch with school from Sunday to Thursday.
 */
async function comingDays(head: ApiAs, iepId: string) {
  const sessions = `/api/v1/iep/ieps/${iepId}/sessions`;
  const { startDate } = await head.get<Week>(sessions);
  for (let turns = 1; turns <= 5; turns++) {
    const week = await head.get<Week>(`${sessions}?week=${after(startDate, 7 * turns)}`);
    const free = week.days.filter((d) => d.isSchoolDay && !d.dayOffNameAr).map((d) => d.date);
    if (free.length >= 2) {
      return { turns, first: free[0], second: free[1], noSchool: after(week.endDate, 1) };
    }
  }
  throw new Error('The branch has no week with two school days in the next five.');
}

const card = (page: Page) => page.locator('app-sessions-card');
const dayOf = (page: Page, day: string) =>
  card(page)
    .locator('.day')
    .filter({
      hasText: new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC',
      }).format(new Date(day)),
    });
async function turnTo(page: Page, turns: number) {
  for (let i = 0; i < turns; i++) {
    const heading = card(page).locator('.week h3');
    const before = await heading.textContent();
    await card(page).getByRole('button', { name: 'Next week' }).click();
    await expect(heading).not.toHaveText(before!);
  }
}

/**
 * The sessions of an Active IEP (masara_docs#88). A new Head Supervisor activates it and plans them. Mohamed, a Specialist in
 * Riyadh, is on the care team and gives the only session service, twice a week. Every name and number here is made up.
 */
test('a Supervisor gives sessions a day, adds one and confirms which go with a lower total; the specialist finds them under "My sessions" and changes nothing', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(300_000);
  const { head, theirs, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'IepSessions', email: 'iep-sessions', discipline: 'IH', service: 'E2EIEHA' },
  );
  await page.goto(`/iep/ieps/${iepId}`);
  await expect(page.locator('app-iep-plan')).toBeVisible();
  await expect(card(page)).toHaveCount(0);

  // 63 days with the first and the last one: nine weeks, with two sessions each.
  await activate(head, iepId, {
    providerId: specialistId,
    serviceId: service.id,
    endDate: dayFromNow(62),
  });
  const { turns, first, second, noSchool } = await comingDays(head, iepId);
  await page.reload();
  const undated = card(page).locator('.undated');
  await undated.getByRole('button', { name: '18 of 18 without a day' }).click();
  const list = undated.locator('app-session-item');
  await expect(list).toHaveCount(18);
  await expect(list.first()).toContainText('Session 1 of 18');
  await expectNoViolations(page, 'sessions without a day', 'app-sessions-card');

  // One after the other, with the keyboard: the list stays open, and the next one has the focus.
  await turnTo(page, turns);
  await list.first().getByRole('button', { name: 'Set the day' }).click();
  await fillDate(list.first().getByLabel('Planned date'), first);
  await expectNoViolations(page, 'form of the day of a session', 'app-sessions-card');
  await page.keyboard.press('Enter');
  await expect(dayOf(page, first)).toContainText('Session 1 of 18');
  await expect(list).toHaveCount(17);
  await expect(list.first()).toContainText('Session 2 of 18');
  await expect(list.first().getByRole('button', { name: 'Set the day' })).toBeFocused();
  await page.keyboard.press('Enter');
  await fillDate(list.first().getByLabel('Planned date'), second);
  await page.keyboard.press('Enter');
  await expect(dayOf(page, second)).toContainText('Session 2 of 18');
  await expect(undated.getByRole('button', { name: '16 of 18 without a day' })).toBeVisible();

  // A day without school is refused at the field, with the reason, and nothing changes.
  await expect(list.first()).toContainText('Session 3 of 18');
  await list.first().getByRole('button', { name: 'Set the day' }).click();
  await fillDate(list.first().getByLabel('Planned date'), noSchool);
  await list.first().getByRole('button', { name: 'Save' }).click();
  await expect(list.first().getByRole('alert')).toContainText(
    'The branch has no school on this day of the week',
  );
  await list.first().getByRole('button', { name: 'Cancel' }).click();
  await expect(undated.getByRole('button', { name: '16 of 18 without a day' })).toBeVisible();
  await expect(page.locator('app-history-card')).toContainText('Day of a session changed');

  // One more. The card follows.
  const item = page.locator('app-session-service-item');
  await item.getByRole('button', { name: 'Add an extra session' }).click();
  await expect(item).toContainText('19 · worked out, 1 of them extra');
  await expect(undated.getByRole('button', { name: '17 of 19 without a day' })).toBeVisible();

  // A total of 1 leaves no room for the later one of the two that have a day.
  await item.getByRole('button', { name: 'Set the total' }).click();
  const total = item.getByLabel('Total sessions');
  await total.fill('1');
  await item.getByRole('button', { name: 'Set by hand' }).click();
  const question = page.getByRole('dialog');
  await expect(question).toContainText('1 session');
  await expect(question).toContainText(shown(second));
  await expect(question).not.toContainText(shown(first));
  await expectNoViolations(page, 'question before sessions with a day are removed');
  await question.getByRole('button', { name: 'Do not save' }).click();
  await expect(question).toHaveCount(0);
  await expect(total).toHaveValue('1');
  await expect(dayOf(page, second)).toContainText('Session 2 of 19');

  await item.getByRole('button', { name: 'Set by hand' }).click();
  await question.getByRole('button', { name: 'Save and remove them' }).click();
  await expect(question).toHaveCount(0);
  await expect(item).toContainText('1 · set by hand');
  await expect(dayOf(page, second)).toContainText('No sessions');
  await expect(dayOf(page, first)).toContainText('Session 1 of 1');
  await expect(undated).toContainText('Each session has a day.');
  await expectNoViolations(page, 'week of the sessions', 'app-sessions-card');

  // The specialist comes from the home page. Other specs give them students too.
  await theirs.goto('/home');
  await theirs.locator('app-home-line.my-sessions').getByRole('link').click();
  await expect(theirs).toHaveURL(/\/iep\/sessions$/);
  const student = theirs.locator('.card').filter({ hasText: `IepSessions ${run}` });
  const more = theirs.getByRole('button', { name: 'Show more students' });
  await expect(async () => {
    if (!(await student.count()) && (await more.count())) await more.click({ timeout: 1000 });
    await expect(student).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  await expect(student).toContainText('1 session is yours');
  await expect(student).toContainText(service.nameEn);
  // Each of its sessions leads to its own page.
  await student.getByRole('heading').getByRole('link').click();
  await expect(theirs.getByRole('heading', { name: 'Sessions', exact: true })).toBeFocused();
  await turnTo(theirs, turns);
  await expect(dayOf(theirs, first)).toContainText('Session 1 of 1');
  await expect(dayOf(theirs, first)).toContainText('Yours');
  await expect(card(theirs).locator('app-session-item').getByRole('button')).toHaveCount(0);
  await expect(theirs.getByRole('button', { name: 'Add an extra session' })).toHaveCount(0);

  // In Arabic, on a phone.
  const phone = await newSession(browser, 'ar');
  await phone.setViewportSize({ width: 390, height: 844 });
  await signIn(phone, MOHAMED);
  await phone.goto('/iep/sessions');
  await expect(phone.getByRole('heading', { name: 'جلساتي مع الطلاب' })).toBeVisible();
  await expect(phone.locator('.card').first()).toBeVisible();
  await expectNoViolations(phone, 'my sessions in Arabic on a phone');
  await phone.goto(`/iep/ieps/${iepId}`);
  await expect(card(phone).locator('.day').first()).toBeVisible();
  await expectNoViolations(phone, 'sessions in Arabic on a phone', 'app-sessions-card');
  const over = await phone.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(over, 'the page is too wide on a phone').toBe(0);

  for (const one of [theirs, phone]) await one.context().close();
});
