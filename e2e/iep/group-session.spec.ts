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
} from '../support';
import { activate, cancelIep, sessionPaths, startedDraft } from './iep-support';
import { newPhone, press, running } from './session-support';

const FIRST = 'GroupApple';
const SECOND = 'GroupZebra';
/** `activate` writes this one for each of the two students. */
const COUNTS = 'Counts to ten';

interface Recorded {
  status: string;
  board: { result: { score: number | null } | null }[];
}

/** The one row of the two students in the Today list. */
const row = (page: Page) =>
  page
    .locator('app-today li button')
    .filter({ hasText: `${FIRST} ${run}` })
    .filter({ hasText: `${SECOND} ${run}` });
const tab = (page: Page, about: string) =>
  page.getByRole('tab').filter({ hasText: `${about} ${run}` });
/** The board that is open: the others are behind the tabs. */
const board = (page: Page) => page.getByRole('tabpanel');
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/**
 * A group session (masara_docs#96). Mohamed, a Specialist in Riyadh, has a session of a group service with each of two students today. Hessa,
 * a Supervisor there, puts them together. Every name is made up.
 */
test('a Supervisor groups two sessions, and the teacher starts them once and records each student separately', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(420_000);
  const first = await startedDraft(
    { page, request, browser },
    {
      ...{ about: FIRST, email: 'iep-group-first' },
      ...{ discipline: 'GQ', service: 'E2EGAA', mode: 'Group' as const },
    },
  );
  const other = await newSession(browser);
  const second = await startedDraft(
    { page: other, request, browser },
    {
      ...{ about: SECOND, email: 'iep-group-second' },
      ...{ discipline: 'GZ', service: 'E2EGZA', mode: 'Group' as const },
    },
  );
  for (const one of [first.theirs, second.theirs, other]) await one.context().close();
  const { ahmed, head, specialistId } = first;
  for (const { iepId, service } of [first, second]) {
    await activate(head, iepId, {
      ...{ providerId: specialistId, serviceId: service.id, mode: 'Group' },
      endDate: dayFromNow(62),
    });
  }

  // The run can be on any day of the week, so today is a school day until the end of it.
  const riyadh = await ahmed.branchId('RUH');
  const asHessa = await ApiAs.signIn(request, HESSA);
  const calendar = `/api/v1/education/branches/${riyadh}/calendar-settings`;
  const { schoolDays } = await asHessa.get<{ schoolDays: string[] }>(calendar);
  const setSchoolDays = (days: string[]) =>
    asHessa.send('put', `${calendar}/school-days`, { days });
  const today = dayFromNow(0);
  const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' })
    .format(new Date(today))
    .toLowerCase();
  const isAdded = !schoolDays.includes(weekday);
  if (isAdded) await setSchoolDays([...schoolDays, weekday]);

  try {
    const [ofFirst] = await sessionPaths(head, first.iepId);
    const [ofSecond] = await sessionPaths(head, second.iepId);
    // A day from the IEP is in force at once. The week of today is that of every run, so nobody approves it here.
    for (const session of [ofFirst, ofSecond]) {
      await head.send('put', `/api/v1${session}/planned-date`, { plannedDate: today });
    }

    await test.step('a Supervisor puts them together with one tap', async () => {
      const hessa = await newSession(browser);
      await signIn(hessa, HESSA);
      await hessa.goto(`/iep/class-schedule?week=${today}&grade=none`);
      const placed = (about: string) =>
        hessa
          .getByRole('row')
          .filter({ hasText: `${about} ${run}` })
          .locator('.session');
      await placed(FIRST).click();
      const group = hessa.getByRole('dialog').locator('app-placed-group');
      const name = new RegExp(`${SECOND} ${run}`);
      await group.getByRole('button', { name }).click();
      await expect(group.getByRole('button', { name: /^Take out of the group/ })).toHaveCount(2);
      await expectNoViolations(hessa, 'the group of a placed session');
      await hessa.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
      for (const [about, with_] of [
        [FIRST, SECOND],
        [SECOND, FIRST],
      ]) {
        await expect(placed(about)).toHaveAccessibleName(
          new RegExp(`Group with .*${with_} ${run}`),
        );
      }
      await hessa.context().close();
    });

    const phone = await newPhone(browser);
    await signIn(phone, MOHAMED);

    await test.step('the teacher finds one row, and starts both at once', async () => {
      await phone.goto('/iep/today');
      await expect(row(phone)).toHaveCount(1);
      await expect(row(phone)).toContainText('Group');
      await expect(phone.locator('app-today li button').filter({ hasText: run })).toHaveCount(1);
      await row(phone).tap();
      const sheet = phone.getByRole('dialog');
      await expect(sheet.getByRole('listitem')).toHaveCount(2);
      await expectNoViolations(phone, 'details of a group');
      await press(sheet, 'Start now');
      await expect(running(phone)).toBeFocused();
      await expect(phone.getByRole('heading', { level: 1 })).toContainText(`${FIRST} ${run}`);
      await expect(phone.getByRole('heading', { level: 1 })).toContainText(`${SECOND} ${run}`);
      // Also when the page did not see the start.
      await phone.reload();
      await expect(phone.getByRole('main').getByRole('link')).toHaveCount(1);
      await phone.getByRole('link', { name: 'Record', exact: true }).tap();
      await expect(phone).toHaveURL(/\/iep\/groups\/[0-9a-f-]+\?session=[0-9a-f-]+$/);
      await expect(phone.getByRole('tab')).toHaveCount(2);
      await expectNoViolations(phone, 'board of a group');
      expect(await overflow(phone)).toBe(0);
    });

    await test.step('each student is recorded separately', async () => {
      const card = board(phone).locator('app-objective-card').filter({ hasText: COUNTS });
      // A tab says "Saved" before anything is recorded too, so the test waits for the answer itself. A reload before it would lose the score.
      const recorded = () =>
        phone.waitForResponse(
          (r) => r.request().method() === 'PUT' && r.url().endsWith('/record') && r.ok(),
        );
      // The address follows the open tab a moment later, and a reload comes back to the student of the address.
      const inAddress = async (about: string) => {
        const id = (await tab(phone, about).getAttribute('id'))!.replace(/^tab-/, '');
        await expect(phone).toHaveURL(new RegExp(`[?&]session=${id}$`));
      };
      await expect(tab(phone, FIRST)).toHaveAttribute('aria-selected', 'true');
      let saved = recorded();
      await press(card, '7');
      // The board that goes out of sight is saved.
      await tab(phone, SECOND).tap();
      await saved;
      await expect(board(phone).locator('app-record-bar')).toContainText(`${SECOND} ${run}`);
      await expect(card).toContainText('Not worked on');
      saved = recorded();
      await press(card, '3');
      await saved;
      await expect(tab(phone, FIRST)).toContainText('Saved');
      await expect(tab(phone, SECOND)).toContainText(/Saved$/);
      // A reload comes back to the same student.
      await inAddress(SECOND);
      await phone.reload();
      await expect(tab(phone, SECOND)).toHaveAttribute('aria-selected', 'true');
      await expect(board(phone).locator('app-record-bar')).toContainText(`${SECOND} ${run}`);
      await expect(card).toContainText('3 / 10');
      await tab(phone, FIRST).tap();
      await expect(card).toContainText('7 / 10');
      await inAddress(FIRST);
      await phone.reload();
      await expect(card).toContainText('7 / 10');
    });

    await test.step('one is finished, and the other one is saved for later', async () => {
      await press(board(phone), 'Finish session');
      const sheet = phone.getByRole('dialog');
      await expect(sheet).toContainText(`${FIRST} ${run}`);
      await press(sheet, 'Sign');
      await expect(sheet).toHaveCount(0);
      await expect(phone.getByRole('heading', { name: 'The session is complete' })).toBeFocused();
      await expect(tab(phone, FIRST)).toContainText('Complete');
      // The other one still runs. Its way back is the board of the group, on its own tab.
      await phone.goto('/iep/today');
      await expect(running(phone)).toBeVisible();
      await expect(phone.getByRole('heading', { level: 1 })).toContainText(`${SECOND} ${run}`);
      await phone.getByRole('link', { name: 'Record', exact: true }).tap();
      await expect(phone.getByRole('tab')).toHaveCount(2);
      await expect(tab(phone, SECOND)).toHaveAttribute('aria-selected', 'true');
      await expect(board(phone)).toContainText('3 / 10');
      await press(board(phone), 'Save for later');
      await expect(phone).toHaveURL(/\/iep\/today$/);
      await expect(running(phone)).toHaveCount(0);
    });

    await test.step('the two sessions hold only their own results', async () => {
      const asMohamed = await ApiAs.signIn(request, MOHAMED);
      for (const [session, status, score, others] of [
        [ofFirst, 'Complete', 7, SECOND],
        [ofSecond, 'Draft', 3, FIRST],
      ] as const) {
        const recorded = await asMohamed.get<Recorded>(`/api/v1${session}`);
        expect(recorded.status).toBe(status);
        const scores = recorded.board.flatMap(({ result }) => (result ? [result.score] : []));
        expect(scores).toEqual([score]);
        expect(JSON.stringify(recorded)).not.toContain(others);
      }
    });

    await test.step('in Arabic', async () => {
      const arabic = await newPhone(browser, 'ar');
      await signIn(arabic, MOHAMED);
      await arabic.goto('/iep/my-week');
      // Each of the two names the other one.
      const withGroup = arabic.locator('app-my-week .session').filter({ hasText: run });
      await expect(withGroup).toHaveCount(2);
      for (const about of [FIRST, SECOND]) {
        await expect(
          withGroup.filter({ hasText: new RegExp(`مجموعة مع .*${about} ${run}`) }),
        ).toHaveCount(1);
      }
      await expectNoViolations(arabic, 'the week with a group in Arabic');
      expect(await overflow(arabic)).toBe(0);
      await arabic.context().close();
    });
    await phone.context().close();
  } finally {
    // The sessions would stand in the day of every later run.
    for (const { iepId } of [first, second]) await cancelIep(head, iepId);
    if (isAdded) await setSchoolDays(schoolDays);
  }
});
