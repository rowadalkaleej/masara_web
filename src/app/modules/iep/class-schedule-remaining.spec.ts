import { canBePressed, expectFocusWaitsOn } from '@shared/testing';
import {
  ScheduleDayChoice,
  ScheduleToPlace,
  ScheduleWeek,
} from './data-access/class-schedule-models';
import { PAGE, openClassSchedule, words } from './testing/open-class-schedule';
import {
  DAYS,
  SUNDAY,
  THURSDAY,
  TUESDAY,
  approved,
  approvedHeader,
  edit,
  header,
  item,
  omar,
  salem,
  week,
} from './testing/schedule-data';

const OF = 'iep.classSchedule.remaining';
const CHOOSE = 'iep.classSchedule.nextStep.choose';
const ACCEPT = `${OF}.accept`;
const ANOTHER = `${OF}.another`;
const LEAVE = `${OF}.leave`;

/** One that is left, on Thursday unless another day is given. Each day before Tuesday has passed. */
const toPlace = (
  sessionServiceId: string,
  suggestedDay: string | null = THURSDAY,
  refused: Partial<Record<string, string>> = {},
): ScheduleToPlace => ({
  sessionServiceId,
  suggestedDay,
  days: DAYS.map(({ date }): ScheduleDayChoice => {
    const code = refused[date] ?? (date < TUESDAY ? 'day_past' : null);
    return {
      date,
      refusal: code
        ? { code: `iep.sessions.${code}`, dayOffNameAr: null, dayOffNameEn: null }
        : null,
      fullRoomIds: [],
    };
  }),
});
const nowhere = (sessionServiceId: string) =>
  toPlace(
    sessionServiceId,
    null,
    Object.fromEntries(DAYS.map(({ date }) => [date, 'teacher_full'])),
  );
const SALEM = 'v-salem-speech';
const OMAR = 'v-omar';
/** In the order of the API: Omar has two left, Salem one. */
const ALL = [toPlace(OMAR, TUESDAY), toPlace(OMAR), toPlace(SALEM)];

/** The answer to a place, after which nothing is left of the student's service. */
const placed = (of: typeof salem, day: string, left: number) =>
  edit({
    item: item(`x-new-${of.id}-${left}`, of, day, { number: 2 }),
    student: { ...of, services: [{ ...of.services[0], left }, ...of.services.slice(1)] },
  });

describe('choosing the remaining days of the Class Schedule', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-04-07T08:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  async function open(list: ScheduleToPlace[] = ALL, shown: ScheduleWeek = week) {
    const p = await openClassSchedule({ url: `${PAGE}?grade=g1`, week: shown });
    await p.click(p.button(CHOOSE));
    const asked = p.asked('GET', '/to-place');
    expect(asked.request.params.toString()).toBe(`week=${SUNDAY}`);
    asked.flush(list);
    await p.render();
    const name = () => p.dialog()!.querySelector('h3');
    return {
      ...p,
      name,
      press: (text: string) => p.click(p.buttonIn(p.dialog()!, text)),
      days: () => [...p.dialog()!.querySelectorAll<HTMLButtonElement>('.days button')],
      day: (text: string) =>
        [...p.dialog()!.querySelectorAll<HTMLButtonElement>('.days button')].find((b) =>
          words(b).startsWith(text),
        ),
      said: (text: string) =>
        vi.waitFor(() =>
          expect(words(document.querySelector('.cdk-live-announcer-element'))).toBe(text),
        ),
    };
  }

  it('shows one session: the student, the service, the teacher, its number and the suggested day', async () => {
    const p = await open();
    const text = words(p.dialog());
    expect(words(p.name())).toBe('Omar');
    expect(text).toContain('Speech therapy · Mona · 45 minutes');
    expect(text).toContain(`${OF}.progress 1 3`);
    expect(text).toContain(`${OF}.suggested Tuesday 7 April`);
    expect(text).not.toContain('Salem');
    // The other days come on a tap.
    expect(p.days()).toHaveLength(0);
    // Nothing is placed by itself.
    p.none('POST', '/places');
    await p.said(`${OF}.now Omar Speech therapy 1 3`);
  });

  it('places the session on the suggested day, reads what is left again, and goes on to the next', async () => {
    const p = await open();
    p.buttonIn(p.dialog()!, ACCEPT)!.click();
    p.buttonIn(p.dialog()!, ACCEPT)!.click();
    await p.render();
    const sent = p.asked('POST', '/places');
    expect(sent.request.body).toEqual({ sessionServiceId: OMAR, day: TUESDAY });
    sent.flush(placed(omar, TUESDAY, 1));
    await p.render();
    await p.answer('GET', '/to-place', [toPlace(OMAR), toPlace(SALEM)]);
    expect(words(p.dialog())).toContain(`${OF}.progress 2 3`);
    expect(words(p.dialog())).toContain(`${OF}.suggested Thursday 9 April`);
    await p.press(ACCEPT);
    await p.answer('POST', '/places', placed(omar, THURSDAY, 0));
    await p.answer('GET', '/to-place', [toPlace(SALEM)]);
    expect(words(p.name())).toBe('Salem');
    expect(document.activeElement).toBe(p.name());
    await p.said(`${OF}.now Salem Speech therapy 3 3`);
  });

  it('has the other days as buttons, a refused one with its reason, and one tap places', async () => {
    const p = await open([toPlace(SALEM, THURSDAY, { [DAYS[3].date]: 'day_off' })]);
    await p.press(ANOTHER);
    expect(p.days().map((b) => [b.disabled, words(b).split('iep.')[1]])).toEqual([
      [true, 'classSchedule.why.past'],
      [true, 'classSchedule.why.past'],
      [false, undefined],
      [true, 'classSchedule.why.dayOff'],
      [false, undefined],
    ]);
    p.day('Tuesday')!.focus();
    await p.click(p.day('Tuesday'));
    expectFocusWaitsOn('Tuesday');
    expect(p.asked('POST', '/places').request.body).toEqual({
      sessionServiceId: SALEM,
      day: TUESDAY,
    });
  });

  it('leaves a session without a day: nothing is sent, and it stays in the count', async () => {
    const p = await open();
    await p.press(LEAVE);
    // The first of the two took no day, so the second still has the same days to choose from.
    expect(words(p.name())).toBe('Omar');
    expect(words(p.dialog())).toContain(`${OF}.progress 2 3`);
    expect(words(p.dialog())).toContain(`${OF}.suggested Tuesday 7 April`);
    await p.press(LEAVE);
    expect(words(p.name())).toBe('Salem');
    expect(document.activeElement).toBe(p.name());
    await p.press(LEAVE);
    expect(words(p.dialog()!.querySelector('app-planned-count'))).toBe(
      'iep.classSchedule.planned iep.sessionCount.other 0 iep.classSchedule.approve.left iep.sessionCount.other 3',
    );
    p.none('POST', '/places');
    await p.press('common.close');
    await p.dialogGone();
    expect(words(p.el.querySelector('.next-step'))).toContain('iep.sessionCount.other 3');
    expect(words(document.activeElement)).toBe(CHOOSE);
  });

  it('does not come back to one that was left after another one was placed', async () => {
    const p = await open([toPlace(OMAR), toPlace(SALEM), toPlace('v-ziad')]);
    await p.press(LEAVE);
    await p.press(ACCEPT);
    await p.answer('POST', '/places', placed(salem, THURSDAY, 0));
    await p.answer('GET', '/to-place', [toPlace(OMAR), toPlace('v-ziad')]);
    expect(words(p.name())).toBe('Ziad');
    expect(words(p.dialog())).toContain(`${OF}.progress 3 3`);
  });

  it('says that no day fits and why, and then offers only to leave it', async () => {
    const p = await open([nowhere(SALEM)]);
    expect(words(p.dialog())).toContain(`${OF}.noDay`);
    expect(p.days().every((day) => day.disabled)).toBe(true);
    expect(words(p.day('Thursday')!)).toContain('why.teacherFull');
    const actions = [...p.dialog()!.querySelectorAll('mat-dialog-actions button')].map(words);
    expect(actions).toEqual(['common.close', LEAVE]);
    expect(p.buttonIn(p.dialog()!, ANOTHER)).toBeUndefined();
  });

  it('shows the days at once when one is free but none is suggested', async () => {
    const p = await open([toPlace(SALEM, null)]);
    expect(words(p.dialog())).toContain(`${OF}.noSuggestion`);
    expect(p.buttonIn(p.dialog()!, ACCEPT)).toBeUndefined();
    expect(canBePressed(p.day('Thursday')!)).toBe(true);
  });

  it('says at the end how many were placed and left, and the next step is the approval', async () => {
    const p = await open([toPlace(SALEM)]);
    await p.press(ACCEPT);
    const last = placed(salem, THURSDAY, 0);
    await p.answer('POST', '/places', {
      ...last,
      schedule: { ...header, version: 6, nextStep: 'Approve' },
    });
    await p.answer('GET', '/to-place', []);
    const end = p.dialog()!.querySelector('app-planned-count');
    expect(words(end)).toBe(
      'iep.classSchedule.planned iep.sessionCount.one 1 iep.classSchedule.approve.noneLeft',
    );
    expect(document.activeElement).toBe(end);
    expect(p.buttonIn(p.dialog()!, LEAVE)).toBeUndefined();
    await p.press('common.close');
    await p.dialogGone();
    expect(words(document.activeElement)).toBe('iep.classSchedule.approve.open');
  });

  it('loses nothing that was accepted when it is closed in the middle', async () => {
    const p = await open([toPlace(SALEM), toPlace(OMAR)]);
    await p.press(ACCEPT);
    await p.answer('POST', '/places', placed(salem, THURSDAY, 0));
    await p.press('common.close');
    await p.dialogGone();
    expect(p.session('x-new-salem-0')).not.toBeNull();
    p.none('DELETE', '/places/x-new-salem-0');
  });

  it('says why a day was refused after all, and offers the same session anew', async () => {
    const p = await open([toPlace(SALEM), toPlace(OMAR)]);
    await p.press(ACCEPT);
    await p.answer('POST', '/places', { code: 'iep.sessions.teacher_full' }, 400);
    await p.answer('GET', '/to-place', [
      toPlace(SALEM, TUESDAY, { [THURSDAY]: 'teacher_full' }),
      toPlace(OMAR),
    ]);
    await p.answer('GET', '', week);
    expect(words(p.dialog()!.querySelector('[role="alert"]'))).toBe(
      'iep.errors.sessions.teacher_full',
    );
    expect(words(p.name())).toBe('Salem');
    expect(words(p.dialog())).toContain(`${OF}.suggested Tuesday 7 April`);
    expect(words(p.dialog())).toContain(`${OF}.progress 1 2`);
    await p.press(LEAVE);
    expect(p.dialog()!.querySelector('[role="alert"]')).toBeNull();
  });

  it('says that somebody else was faster when they gave the session a day', async () => {
    const p = await open([toPlace(SALEM), toPlace(OMAR)]);
    await p.press(ACCEPT);
    await p.answer('POST', '/places', { code: 'iep.class_schedule.nothing_left' }, 409);
    await p.answer('GET', '/to-place', [toPlace(OMAR)]);
    await p.answer('GET', '', week);
    expect(words(p.dialog()!.querySelector('[role="alert"]'))).toBe(
      'iep.classSchedule.changedMeanwhile',
    );
    expect(words(p.name())).toBe('Omar');
    expect(words(p.dialog())).toContain(`${OF}.progress 1 1`);
  });

  it('closes when the week is over by now, and the page says so', async () => {
    const p = await open();
    await p.press(ACCEPT);
    await p.answer('POST', '/places', { code: 'iep.class_schedule.week_over' }, 409);
    await p.answer('GET', '', { ...week, schedule: { ...header, isOver: true, nextStep: null } });
    await p.dialogGone();
    expect(words(p.el.querySelector('[role="alert"]'))).toBe('iep.errors.class_schedule.week_over');
  });

  it('says that the sessions could not be read, and reads them again', async () => {
    const p = await openClassSchedule({ url: `${PAGE}?grade=g1` });
    await p.click(p.button(CHOOSE));
    await p.answer('GET', '/to-place', {}, 503);
    expect(words(p.dialog())).toContain('common.loadFailed');
    await p.click(p.buttonIn(p.dialog()!, 'common.retry'));
    await p.answer('GET', '/to-place', [toPlace(SALEM)]);
    expect(words(p.dialog()!.querySelector('h3'))).toBe('Salem');
  });

  it('keeps the focus in the dialog when the list cannot be read again after a place', async () => {
    const p = await open();
    await p.press(ACCEPT);
    await p.answer('POST', '/places', placed(omar, TUESDAY, 1));
    await p.answer('GET', '/to-place', {}, 503);
    expect(document.activeElement).toBe(p.dialog()!.querySelector('app-load-failed'));
    await p.click(p.buttonIn(p.dialog()!, 'common.retry'));
    await p.answer('GET', '/to-place', [toPlace(OMAR), toPlace(SALEM)]);
    expect(document.activeElement).toBe(p.name());
  });

  it('says in an approved week that a day counts at once', async () => {
    const isApproved = { ...approved, schedule: approvedHeader };
    const p = await open(ALL, isApproved);
    expect(words(p.dialog())).toContain('iep.classSchedule.session.countsAtOnce');
  });
});
