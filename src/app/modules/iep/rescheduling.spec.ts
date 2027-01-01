import { TestBed } from '@angular/core/testing';
import { TestRequest } from '@angular/common/http/testing';
import { canBePressed, expectFocusWaitsOn, whyNot } from '@shared/testing';
import {
  ReschedulingChoice,
  ReschedulingItem,
  ReschedulingReasonCode,
} from './data-access/rescheduling-models';
import { ScheduleDayChoice, SessionPriority } from './data-access/class-schedule-models';
import { PAGE, REFUSED, openClassSchedule, words } from './testing/open-class-schedule';
import {
  DAYS,
  MONDAY,
  SUNDAY,
  THURSDAY,
  TUESDAY,
  WEDNESDAY,
  huda,
  mona,
  omar,
  rami,
  salem,
  speech,
  week,
} from './testing/schedule-data';

const OF = 'iep.rescheduling';
const LIST = '/to-reschedule';

const waiting = (
  sessionId: string,
  of: typeof salem,
  priority: SessionPriority,
  code: ReschedulingReasonCode = 'StaffAbsent',
  extra: Partial<ReschedulingItem> = {},
): ReschedulingItem => ({
  sessionId,
  iepId: 'i1',
  student: of,
  service: speech,
  day: WEDNESDAY,
  priority,
  minutes: 45,
  teacher: mona,
  reasons: [
    {
      code,
      dayOffNameAr: code === 'DayOff' ? 'يوم التأسيس' : null,
      dayOffNameEn: code === 'DayOff' ? 'Founding day' : null,
    },
  ],
  waitingSince: TUESDAY,
  version: 7,
  ...extra,
});
/** It stays where the focus can be while it is off. */
const isOff = (button: HTMLElement) =>
  !button.hasAttribute('disabled') && button.getAttribute('aria-disabled') === 'true';
const FIRST = waiting('x1', salem, 'High');
const SECOND = waiting('x2', omar, 'Low', 'DayOff');

const day = (date: string, code: string | null = null): ScheduleDayChoice => ({
  date,
  refusal: code ? { code: `iep.sessions.${code}`, dayOffNameAr: null, dayOffNameEn: null } : null,
  fullRoomIds: [],
});
/** Rami can stand in and Huda is absent. Tuesday and Thursday are free, and Tuesday is suggested. */
const choice = (
  sessionId: string,
  extra: Partial<ReschedulingChoice> = {},
): ReschedulingChoice => ({
  sessionId,
  teachers: [
    { person: rami, isProvider: false, refusal: null },
    {
      person: huda,
      isProvider: false,
      refusal: { code: 'iep.sessions.teacher_absent', dayOffNameAr: null, dayOffNameEn: null },
    },
  ],
  holders: [],
  holderId: mona.id,
  startDate: SUNDAY,
  endDate: THURSDAY,
  suggestedDay: TUESDAY,
  days: [
    day(SUNDAY, 'day_past'),
    day(MONDAY, 'day_past'),
    day(TUESDAY),
    day(WEDNESDAY, 'teacher_absent'),
    day(THURSDAY),
  ],
  ...extra,
});

describe('the sessions that need rescheduling', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-04-07T08:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  async function open(items: ReschedulingItem[] = [FIRST, SECOND], url = PAGE) {
    const p = await openClassSchedule({ url });
    await p.answer('GET', LIST, items);
    const session = (method: string, path: string): TestRequest =>
      p.http.expectOne((r) => r.method === method && r.url === `/api/v1/iep/sessions/${path}`);
    const card = () => p.el.querySelector('app-rescheduling-card')!;
    return {
      ...p,
      card,
      session,
      name: () => p.dialog()!.querySelector('h3'),
      press: (text: string) => p.click(p.buttonIn(p.dialog()!, text)),
      day: (text: string) =>
        [...p.dialog()!.querySelectorAll<HTMLButtonElement>('.days button')].find((b) =>
          words(b).startsWith(text),
        )!,
      /** Opens the step at the first session. */
      start: async (first = items[0]) => {
        await p.click(p.buttonIn(card(), `${OF}.decide`));
        await p.answer('GET', LIST, items);
        await p.answer('GET', `${LIST}/${first.sessionId}`, choice(first.sessionId));
      },
    };
  }

  it('are listed by priority, each with its day, its reason and since when it waits', async () => {
    const p = await open();
    expect([...p.card().querySelectorAll('h3')].map(words)).toEqual([
      'iep.classSchedule.priority: iep.classSchedule.priorities.High',
      'iep.classSchedule.priority: iep.classSchedule.priorities.Low',
    ]);
    const lines = [...p.card().querySelectorAll('li')].map(words);
    expect(lines[0]).toContain('Salem Speech therapy · Wednesday 8 April');
    expect(lines[0]).toContain(`${OF}.reasons.StaffAbsent`);
    expect(lines[0]).toContain(`${OF}.since`);
    expect(lines[1]).toContain('Omar');
    expect(lines[1]).toContain(`${OF}.reasons.DayOff`);
  });

  it('show nothing when there is none', async () => {
    const p = await open([]);
    expect(words(p.card())).toBe('');
  });

  it('open one at a time, with the reason, the care team and the days', async () => {
    const p = await open();
    await p.start();
    const text = words(p.dialog());
    expect(words(p.name())).toBe('Salem');
    expect(text).toContain('iep.classSchedule.remaining.progress 1 2');
    expect(text).toContain(`${OF}.reasons.StaffAbsent`);
    expect(canBePressed(p.buttonIn(p.dialog()!, 'Rami')!)).toBe(true);
    expect(whyNot(p.buttonIn(p.dialog()!, 'Huda')!)).toBe('iep.classSchedule.why.absent');
    expect(text).toContain('iep.classSchedule.why.absent');
    expect(text).toContain('iep.classSchedule.remaining.suggested Tuesday 7 April');
    expect(DAYS.map((d, i) => [i, p.day(['Sun', 'Mon', 'Tue', 'Wed', 'Thu'][i]).disabled])).toEqual(
      [
        [0, true],
        [1, true],
        [2, false],
        [3, true],
        [4, false],
      ],
    );
  });

  it('get a substitute with one tap, and then the next one is shown', async () => {
    const p = await open();
    await p.start();
    p.buttonIn(p.dialog()!, 'Rami')!.focus();
    await p.press('Rami');
    expectFocusWaitsOn('Rami');
    const sent = p.session('PUT', 'x1/substitute');
    expect(sent.request.body).toEqual({ userId: rami.id });
    expect(sent.request.headers.get('If-Match')).toBe('"7"');
    sent.flush({});
    await p.render();
    await p.answer('GET', LIST, [SECOND]);
    await p.answer('GET', `${LIST}/x2`, choice('x2', { teachers: [] }));
    expect(words(p.name())).toBe('Omar');
    expect(document.activeElement).toBe(p.name());
    expect(words(p.dialog())).toContain('iep.classSchedule.remaining.progress 2 2');
    expect(words(p.dialog())).not.toContain(`${OF}.sameDay`);
  });

  /** Mona gives the service. Rami was the substitute, and is no longer on the care team. */
  it('go back to the provider, and ask who holds them on another day, when the substitute left', async () => {
    const left = waiting('x4', salem, 'High', 'StaffLeft', { teacher: rami });
    const p = await open([left]);
    await p.click(p.buttonIn(p.card(), `${OF}.decide`));
    await p.answer('GET', LIST, [left]);
    const answer = choice('x4', {
      teachers: [
        { person: mona, isProvider: true, refusal: null },
        { person: huda, isProvider: false, refusal: null },
      ],
      holders: [mona, huda],
    });
    await p.answer('GET', `${LIST}/x4`, answer);
    // The service has its provider still.
    expect(p.dialog()!.querySelector('a')).toBeNull();
    expect(words(p.buttonIn(p.dialog()!, 'Mona')!.parentElement)).toContain(`${OF}.provider`);

    const radios = () => [
      ...p.dialog()!.querySelectorAll<HTMLInputElement>('mat-radio-button input'),
    ];
    expect(radios().map((r) => [r.value, r.checked])).toEqual([
      [mona.id, true],
      [huda.id, false],
    ]);
    await p.click(radios()[1]);
    const asked = p.asked('GET', `${LIST}/x4`);
    expect(asked.request.params.get('holderId')).toBe(huda.id);
    asked.flush({ ...answer, holderId: huda.id });
    await p.render();
    await p.click(p.day('Thursday'));
    const planned = p.session('PUT', 'x4/planned-date');
    expect(planned.request.body).toEqual({ plannedDate: THURSDAY, holderId: huda.id });
    planned.flush({ code: 'iep.sessions.teacher_full' }, REFUSED(400));
    await p.render();
    await p.answer('GET', LIST, [left]);
    await p.answer('GET', `${LIST}/x4`, answer);

    await p.press('Mona');
    expect(p.session('PUT', 'x4/substitute').request.body).toEqual({ userId: null });
  });

  it('say why each day and button is off', async () => {
    const p = await open();
    await p.click(p.buttonIn(p.card(), `${OF}.decide`));
    await p.answer('GET', LIST, [FIRST, SECOND]);
    // Its own day is free in itself, but it is there already.
    const own = choice('x1').days.map((d) => (d.date === WEDNESDAY ? day(WEDNESDAY) : d));
    await p.answer('GET', `${LIST}/x1`, choice('x1', { days: own }));
    expect(p.day('Wed').disabled).toBe(true);
    expect(words(p.day('Wed'))).toContain(`${OF}.ownDay`);
    const previous = p.buttonIn(p.dialog()!, 'iep.sessions.week.previous')!;
    expect(isOff(previous)).toBe(true);
    const why = document.getElementById(previous.getAttribute('aria-describedby')!);
    expect(words(why)).toBe(`${OF}.firstWeek`);
  });

  it('keep the focus on the button of the week while the next one is read', async () => {
    const p = await open();
    await p.start();
    const next = p.buttonIn(p.dialog()!, 'iep.sessions.week.next')!;
    next.focus();
    await p.click(next);
    expect(document.activeElement).toBe(next);
    expect(isOff(next)).toBe(true);
    // Nor can what is offered for the week before be chosen until then.
    await p.press(`${OF}.notHeld`);
    await p.press('Rami');
    await p.click(p.day('Thursday'));
    expect(p.dialog()!.querySelector('app-not-held-form')).toBeNull();
    p.http.expectNone((r) => r.method === 'PUT');
    // A second press while it loads asks for nothing.
    await p.click(next);
    p.asked('GET', `${LIST}/x1`).flush(choice('x1', { startDate: '2026-04-12' }));
    await p.render();
    expect(document.activeElement).toBe(next);
    expect(isOff(next)).toBe(false);
  });

  it('get another day, also one of the next week', async () => {
    const p = await open();
    await p.start();
    await p.press('iep.sessions.week.next');
    const asked = p.asked('GET', `${LIST}/x1`);
    expect(asked.request.params.get('week')).toBe('2026-04-12');
    asked.flush(
      choice('x1', {
        startDate: '2026-04-12',
        endDate: '2026-04-16',
        suggestedDay: null,
        days: [day('2026-04-12', 'room_full'), day('2026-04-13')],
      }),
    );
    await p.render();
    expect(words(p.day('Sunday'))).toContain(`${OF}.roomFull`);
    await p.click(p.day('Monday'));
    expect(p.session('PUT', 'x1/planned-date').request.body).toEqual({ plannedDate: '2026-04-13' });
  });

  it('are marked as Not held only with a reason', async () => {
    const p = await open();
    await p.start();
    await p.press(`${OF}.notHeld`);
    await p.press('iep.record.notHeld.send');
    p.http.expectNone((r) => r.method === 'POST');
    await p.click(p.dialog()!.querySelector('input[value="StaffAbsent"]'));
    await p.press('iep.record.notHeld.send');
    expect(p.session('POST', 'x1/not-held').request.body).toEqual({
      reason: 'StaffAbsent',
      text: null,
    });
  });

  it('stay in the list when they are passed over, and nothing is sent', async () => {
    const p = await open();
    await p.start();
    await p.press(`${OF}.leave`);
    await p.answer('GET', `${LIST}/x2`, choice('x2'));
    expect(words(p.name())).toBe('Omar');
    await p.press(`${OF}.leave`);
    expect(words(p.dialog())).toContain(`${OF}.someLeft`);
    p.http.expectNone((r) => r.method !== 'GET');
    await p.press('common.close');
    await p.dialogGone();
    // The list and the week are read again: something can have been decided.
    await p.answer('GET', LIST, [FIRST, SECOND]);
    await p.answer('GET', '', week);
    expect(p.card().querySelectorAll('li')).toHaveLength(2);
  });

  it('say why a decision was refused, and are offered anew', async () => {
    const p = await open();
    await p.start();
    await p.click(p.day('Thursday'));
    p.session('PUT', 'x1/planned-date').flush({ code: 'iep.sessions.teacher_full' }, REFUSED(400));
    await p.render();
    await p.answer('GET', LIST, [{ ...FIRST, version: 8 }, SECOND]);
    await p.answer('GET', `${LIST}/x1`, choice('x1'));
    expect(words(p.dialog()!.querySelector('[role="alert"]'))).toBe(
      'iep.errors.sessions.teacher_full',
    );
    expect(p.toasts()).toEqual([]);
    await p.press('Rami');
    expect(p.session('PUT', 'x1/substitute').request.headers.get('If-Match')).toBe('"8"');
  });

  it('say that somebody else decided meanwhile', async () => {
    const p = await open();
    await p.start();
    await p.press('Rami');
    p.session('PUT', 'x1/substitute').flush({ code: 'common.conflict' }, REFUSED(409));
    await p.render();
    await p.answer('GET', LIST, [SECOND]);
    await p.answer('GET', `${LIST}/x2`, choice('x2'));
    expect(words(p.dialog()!.querySelector('[role="alert"]'))).toBe(
      'iep.classSchedule.changedMeanwhile',
    );
    expect(words(p.name())).toBe('Omar');
  });

  it('lead to the IEP when the provider no longer works with the student', async () => {
    const left = waiting('x3', salem, 'Normal', 'StaffLeft');
    const p = await open([left]);
    await p.click(p.buttonIn(p.card(), `${OF}.decide`));
    await p.answer('GET', LIST, [left]);
    // Nobody is chosen for another day yet, so there are no days.
    const nobody = { holders: [huda, rami], holderId: null, suggestedDay: null, days: [] };
    await p.answer('GET', `${LIST}/x3`, choice('x3', nobody));
    expect(p.dialog()!.querySelector('.days button')).toBeNull();
    expect(p.dialog()!.querySelector('a')!.getAttribute('href')).toBe('/iep/ieps/i1');
  });

  it('open by themselves when a message leads there', async () => {
    const p = await open([FIRST], `${PAGE}?reschedule=true`);
    await p.answer('GET', LIST, [FIRST]);
    await p.answer('GET', `${LIST}/x1`, choice('x1'));
    expect(words(p.name())).toBe('Salem');
    await p.press('common.close');
    await p.dialogGone();
    await p.answer('GET', LIST, [FIRST]);
    // Only once.
    expect(p.dialog()).toBeNull();
  });

  it('open at the session of the address, and at none when somebody decided on that one', async () => {
    const other = {
      ...FIRST,
      sessionId: 'x9',
      student: { ...FIRST.student, id: 's9', fullNameAr: 'Nora', fullNameEn: 'Nora' },
    };
    const p = await open([FIRST, other], `${PAGE}?reschedule=x9`);
    await p.answer('GET', LIST, [FIRST, other]);
    await p.answer('GET', `${LIST}/x9`, choice('x9'));
    expect(words(p.name())).toBe('Nora');

    TestBed.resetTestingModule();
    const gone = await open([FIRST], `${PAGE}?reschedule=x9`);
    expect(gone.dialog()).toBeNull();
  });
});
