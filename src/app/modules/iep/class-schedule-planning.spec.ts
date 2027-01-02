import { expectFocusOn, expectFocusWaitsOn, expectFocusNotNowOn, whyNot } from '@shared/testing';
import { ScheduleDayChoice, ScheduleItem } from './data-access/class-schedule-models';
import { OpenOptions, PAGE, openClassSchedule, words } from './testing/open-class-schedule';
import {
  DAYS,
  MONDAY,
  SUNDAY,
  THURSDAY,
  TUESDAY,
  WEDNESDAY,
  approved,
  edit,
  item,
  itemOf,
  mona,
  noura,
  omar,
  salem,
  teacher,
  week,
} from './testing/schedule-data';

const GRADE_1 = `${PAGE}?grade=g1`;
const refusal = (code: string, dayOffNameAr: string | null = null) => ({
  code: `iep.sessions.${code}`,
  dayOffNameAr,
  dayOffNameEn: dayOffNameAr,
});
/** The days for one session: past, past, free, a day off and free, but for what is given. */
const choice = (
  sessionServiceId: string,
  own: Partial<Record<string, Partial<ScheduleDayChoice>>> = {},
) => ({
  sessionServiceId,
  sessionId: `next-of-${sessionServiceId}`,
  number: 2,
  days: DAYS.map(({ date }) => ({
    date,
    refusal:
      date < TUESDAY
        ? refusal('day_past')
        : date === WEDNESDAY
          ? refusal('day_off', 'Founding day')
          : null,
    fullRoomIds: [],
    ...own[date],
  })),
});

describe('planning in the Class Schedule', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-04-07T08:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  describe('a free cell', () => {
    async function openCell(studentId: string, choices: object[], options: OpenOptions = {}) {
      const p = await openClassSchedule({ url: GRADE_1, ...options });
      await p.click(p.cell(studentId, THURSDAY));
      const asked = p.asked('GET', '/days');
      expect(asked.request.params.get('studentId')).toBe(studentId);
      expect(asked.request.params.get('week')).toBe(THURSDAY);
      asked.flush(choices);
      await p.render();
      return p;
    }

    it('places the next session of a service with one tap, and the student is complete', async () => {
      const p = await openCell(salem.id, [choice('v-salem-speech'), choice('v-salem-motor')]);
      expect(words(p.dialog())).toContain('Speech therapy Mona');
      // Nothing of it is left for this week, so it stands behind another button.
      expect(words(p.dialog())).not.toContain('Motor skills');

      const service = p.buttonIn(p.dialog()!, 'Speech therapy')!;
      service.click();
      service.click();
      await p.render();
      const sent = p.asked('POST', '/places');
      expect(sent.request.body).toEqual({ sessionServiceId: 'v-salem-speech', day: THURSDAY });
      const [ofSpeech, ofMotor] = salem.services;
      sent.flush(
        edit({
          item: item('x-new', salem, THURSDAY, { number: 2 }),
          student: { ...salem, services: [{ ...ofSpeech, left: 0 }, ofMotor] },
        }),
      );
      await p.dialogGone();
      expect(p.session('x-new')).toBe(document.activeElement);
      expect(p.heads()[0]).toBe('Salem iep.classSchedule.complete');
      // The answer carries what changed, so the week is not read again.
      p.none('GET');
    });

    it('says why a service cannot stand on this day', async () => {
      const p = await openCell(salem.id, [
        choice('v-salem-speech', { [THURSDAY]: { refusal: refusal('teacher_absent') } }),
      ]);
      const service = p.buttonIn(p.dialog()!, 'Speech therapy')!;
      expect(service.disabled).toBe(true);
      expect(words(service)).toBe('Speech therapy Mona iep.classSchedule.why.absent');
    });

    it('places a session beyond what is left behind "Place another session"', async () => {
      const p = await openCell(salem.id, [choice('v-salem-speech'), choice('v-salem-motor')]);
      await p.click(p.buttonIn(p.dialog()!, 'iep.classSchedule.place.extra'));
      await p.click(p.buttonIn(p.dialog()!, 'Motor skills Rami'));
      expect(p.asked('POST', '/places').request.body.sessionServiceId).toBe('v-salem-motor');
    });

    it('says that every session of the student has a day', async () => {
      const p = await openCell(noura.id, []);
      expect(words(p.dialog())).toContain('iep.classSchedule.place.noneWithoutDay');
      expect(p.buttonIn(p.dialog()!, 'iep.classSchedule.place.extra')).toBeUndefined();
    });

    it('says why a session was refused after all, and offers anew', async () => {
      const p = await openCell(salem.id, [choice('v-salem-speech')]);
      const service = p.buttonIn(p.dialog()!, 'Speech therapy')!;
      service.focus();
      await p.click(service);
      expectFocusWaitsOn('Speech therapy');
      await p.answer('POST', '/places', { code: 'iep.sessions.teacher_full' }, 400);
      expectFocusOn('Speech therapy');
      expect(words(p.dialog()!.querySelector('[role="alert"]'))).toBe(
        'iep.errors.sessions.teacher_full',
      );
      p.asked('GET', '/days');
      p.asked('GET');
    });

    it('says that the days could not be read', async () => {
      const p = await openClassSchedule({ url: GRADE_1 });
      await p.click(p.cell(salem.id, THURSDAY));
      await p.answer('GET', '/days', {}, 503);
      expect(words(p.dialog())).toContain('common.loadFailed');
      await p.click(p.buttonIn(p.dialog()!, 'common.retry'));
      await p.answer('GET', '/days', [choice('v-salem-speech')]);
      expect(p.buttonIn(p.dialog()!, 'Speech therapy')).toBeDefined();
    });
  });

  describe('a placed session', () => {
    async function openSession(
      id: string,
      own: Parameters<typeof choice>[1] = {},
      options: OpenOptions = {},
    ) {
      const p = await openClassSchedule({ url: GRADE_1, ...options });
      await p.click(p.session(id));
      const asked = p.asked('GET', '/days');
      expect(asked.request.params.get('sessionId')).toBe(id);
      asked.flush([choice('v', own)]);
      await p.render();
      const day = (name: string) =>
        [...p.dialog()!.querySelectorAll<HTMLButtonElement>('.days button')].find((b) =>
          words(b).startsWith(name),
        )!;
      const save = () => p.click(p.buttonIn(p.dialog()!, 'common.save'));
      return { ...p, day, save };
    }

    it('says what the register leaves out, with a link to the IEPs of the student', async () => {
      const { dialog } = await openSession('x-salem');
      const text = words(dialog());
      expect(text).toContain('Salem');
      expect(text).toContain('Speech therapy · iep.sessions.numberAlone 1');
      expect(text).toContain('Mona · 45 minutes');
      expect(text).toContain('Blue');
      expect(text).toContain('iep.classSchedule.priorities.Normal');
      expect(dialog()!.querySelector('a')!.getAttribute('href')).toBe('/iep/students/salem');
    });

    it('offers no day before it is known which are possible, and says so at each', async () => {
      const p = await openClassSchedule({ url: GRADE_1 });
      await p.click(p.session('x-salem'));
      const days = () => [...p.dialog()!.querySelectorAll('.days button')].map(whyNot);
      const notKnown = Array.from({ length: 5 }, () => 'iep.classSchedule.why.notKnown');
      expect(days()).toEqual(notKnown);
      p.asked('GET', '/days').flush(null, { status: 503, statusText: 'Unavailable' });
      await p.render();
      expect(days()).toEqual(notKnown);
    });

    it('has the days as buttons, each that is off with its reason', async () => {
      const { day } = await openSession('x-salem', {
        [THURSDAY]: { refusal: refusal('student_full') },
      });
      const all = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'].map(day);
      expect(all.map((b) => [b.disabled, b.getAttribute('aria-pressed')])).toEqual([
        [true, 'false'],
        [true, 'false'],
        [false, 'true'],
        [true, 'false'],
        [true, 'false'],
      ]);
      expect(all.map((b) => words(b).split('iep.')[1])).toEqual([
        'classSchedule.why.past',
        'classSchedule.why.past',
        undefined,
        'classSchedule.why.dayOff',
        'classSchedule.why.studentFull',
      ]);
    });

    it('sends the day, the Room and the priority together, with the version of the session', async () => {
      const p = await openSession('x-salem');
      await p.click(p.day('Thursday'));
      await p.choose('place-room', 'Red');
      await p.choose('place-priority', 'High');
      await p.save();
      const sent = p.asked('PUT', '/places/x-salem');
      expect(sent.request.body).toEqual({ day: THURSDAY, roomId: 'r2', priority: 'High' });
      expect(sent.request.headers.get('If-Match')).toBe('"10"');
      const after = { ...itemOf('x-salem'), day: THURSDAY, version: 11 };
      // Noura moves up in the day that it left.
      sent.flush(
        edit({
          item: after,
          around: [{ ...itemOf('x-noura'), position: 2 }],
          student: salem,
        }),
      );
      await p.dialogGone();
      const cells = [...p.el.querySelectorAll('tbody tr:first-child td')].map(words);
      expect(cells).toEqual(['', '', 'Motor skills', '', 'Speech therapy']);
      expect(p.session('x-salem')).toBe(document.activeElement);
      p.none('GET');
    });

    it('has the Rooms that are full on the chosen day off, and says so', async () => {
      const p = await openSession('x-salem', {
        [TUESDAY]: { fullRoomIds: ['r2'] },
        [THURSDAY]: { fullRoomIds: ['r1'] },
      });
      const options = async () => {
        await p.click(document.querySelector('#place-room'));
        const found = [...document.querySelectorAll('mat-option')].map((o) => [
          words(o),
          o.getAttribute('aria-disabled'),
        ]);
        await p.click(document.querySelector('mat-option[aria-selected="true"]'));
        return found;
      };
      expect(await options()).toEqual([
        ['iep.classSchedule.noRoom', 'false'],
        ['Blue', 'false'],
        ['iep.classSchedule.roomFull Red', 'true'],
      ]);
      // The Room that it has is full on the other day: it is said at the Room, and nothing is sent.
      await p.click(p.day('Thursday'));
      expect(words(p.dialog()!.querySelector('#room-refused'))).toBe(
        'iep.classSchedule.session.roomIsFull',
      );
      await p.save();
      p.none('PUT', '/places/x-salem');
    });

    it.each([
      ['teacher_absent', {}, '#day-refused', 'iep.errors.sessions.teacher_absent'],
      [
        'day_off',
        { dayOffNameAr: 'العيد', dayOffNameEn: 'Eid' },
        '#day-refused',
        'iep.errors.sessions.day_off Eid',
      ],
      ['room_full', { roomName: 'Red' }, '#room-refused', 'iep.errors.sessions.room_full Red'],
    ])('says the refusal %s at its field', async (code, args, place, says) => {
      const p = await openSession('x-salem');
      await p.click(p.day('Thursday'));
      await p.save();
      const body = { code: `iep.sessions.${code}`, ...args };
      await p.answer('PUT', '/places/x-salem', body, 400);
      expect(words(p.dialog()!.querySelector(place))).toBe(says);
      expect(p.day('Thursday').getAttribute('aria-pressed')).toBe('true');
    });

    it('takes the session out of the week, and the focus is where it stood', async () => {
      const p = await openSession('x-salem');
      await p.click(p.buttonIn(p.dialog()!, 'iep.classSchedule.session.remove'));
      const sent = p.asked('DELETE', '/places/x-salem');
      expect(sent.request.headers.get('If-Match')).toBe('"10"');
      sent.flush(edit({ student: { ...salem, services: [{ ...salem.services[0], left: 2 }] } }));
      await p.dialogGone();
      expect(p.session('x-salem')).toBeNull();
      expect(p.heads()[0]).toBe('Salem iep.classSchedule.left.other 2');
      expect(p.cell(salem.id, TUESDAY)).toBe(document.activeElement);
    });

    it('says of a problem what is wrong', async () => {
      const { dialog } = await openSession('x-problem');
      expect(words(dialog()!.querySelector('.alert'))).toBe('iep.classSchedule.problems.absent');
    });

    it('says in an approved week that a change counts at once and that the teacher is told', async () => {
      const { dialog } = await openSession('x-salem', {}, { week: approved });
      expect(words(dialog())).toContain('iep.classSchedule.session.countsAtOnce');
    });

    it('says in a draft that a day from the IEP is in force', async () => {
      const inForce = await openSession('x-motor');
      expect(words(inForce.dialog())).toContain('iep.classSchedule.session.inForce');
    });

    it('lets one of a day that has passed only go to a later day', async () => {
      const past = { ...itemOf('x-salem'), day: MONDAY };
      const p = await openSession(
        'x-salem',
        { [MONDAY]: { refusal: null } },
        { week: { ...week, items: [past] } },
      );
      const isOff = (id: string) =>
        document.querySelector(`#${id}`)!.getAttribute('aria-disabled') === 'true';
      expect([isOff('place-room'), isOff('place-priority')]).toEqual([true, true]);
      expect(words(p.dialog())).toContain('iep.classSchedule.session.fromPast');
      await p.click(p.day('Thursday'));
      expect([isOff('place-room'), isOff('place-priority')]).toEqual([false, false]);
    });

    it('is only read once it is no longer Planned', async () => {
      const p = await openClassSchedule();
      await p.click(p.session('x-omar-old'));
      p.none('GET', '/days');
      const text = words(p.dialog());
      expect(text).toContain('iep.sessions.statuses.Complete');
      expect(text).toContain('Monday 6 April');
      expect(p.dialog()!.querySelector('.days')).toBeNull();
      expect(p.buttonIn(p.dialog()!, 'common.save')).toBeUndefined();
    });

    it('can still be taken out when it was started after it was placed', async () => {
      const started: ScheduleItem = {
        ...itemOf('x-salem'),
        status: 'Draft',
        canChange: false,
        problem: 'iep.sessions.not_planned',
      };
      const p = await openClassSchedule({ url: GRADE_1, week: { ...week, items: [started] } });
      await p.click(p.session('x-salem'));
      expect(words(p.dialog())).toContain('iep.classSchedule.problems.notPlanned');
      await p.click(p.buttonIn(p.dialog()!, 'iep.classSchedule.session.remove'));
      p.asked('DELETE', '/places/x-salem');
    });

    it('stays open with what was chosen when somebody else was faster, and shows what is true now', async () => {
      const p = await openSession('x-salem');
      await p.choose('place-priority', 'Low');
      await p.save();
      await p.answer('PUT', '/places/x-salem', { code: 'common.concurrency_conflict' }, 409);
      expect(words(p.dialog()!.querySelector('.alert'))).toBe('iep.classSchedule.changedMeanwhile');
      expect(p.toasts()).toEqual([]);
      const theirs = { ...itemOf('x-salem'), day: THURSDAY, version: 12 };
      await p.answer('GET', '', { ...week, items: [theirs] });
      for (const request of p.http.match((r) => r.url.endsWith('/days'))) {
        if (!request.cancelled) request.flush([choice('v')]);
      }
      await p.render();
      expect(p.router.url).toBe(GRADE_1);
      expect(p.day('Thursday').getAttribute('aria-pressed')).toBe('true');
      expect(words(document.querySelector('#place-priority'))).toBe(
        'iep.classSchedule.priorities.Low',
      );
      await p.save();
      const again = p.asked('PUT', '/places/x-salem');
      expect(again.request.headers.get('If-Match')).toBe('"12"');
      expect(again.request.body).toEqual({ day: THURSDAY, roomId: 'r1', priority: 'Low' });
    });

    it('closes when somebody else took it out, and the page says that', async () => {
      const p = await openSession('x-salem');
      await p.click(p.day('Thursday'));
      await p.save();
      await p.answer('PUT', '/places/x-salem', { code: 'common.concurrency_conflict' }, 409);
      await p.answer('GET', '', { ...week, items: [] });
      await p.dialogGone();
      expect(words(p.el.querySelector('.alert'))).toBe('iep.classSchedule.changedMeanwhile');
    });
  });

  describe("the list of a teacher's day", () => {
    const names = (root: Element) => [...root.querySelectorAll('li .name')].map(words);

    async function openDay(options: OpenOptions = {}, day = TUESDAY) {
      const p = await openClassSchedule({ url: `${PAGE}?by=teacher`, ...options });
      await p.click(p.el.querySelector(`#day-${mona.id}-${day}`));
      const press = (step: 'up' | 'down', id: string) =>
        p.click(p.dialog()!.querySelector(`[id="${step}-${id}"]`));
      return { ...p, press };
    }
    const ordered = (...ids: string[]) =>
      edit({
        around: ids.map((id, i) => ({ ...itemOf(id), position: i + 1, version: 20 })),
        teachers: [teacher(mona, { [TUESDAY]: { sessions: 4, minutes: 300 } })],
      });

    it('is numbered, in groups by priority, with the minutes of the day', async () => {
      const { dialog } = await openDay({
        week: {
          ...week,
          teachers: [teacher(mona, { [TUESDAY]: { sessions: 4, minutes: 150 } })],
        },
      });
      const text = words(dialog());
      expect(text).toContain('Mona');
      expect(text).toContain('Tuesday 7 April · iep.classSchedule.day.minutesOf 150 300');
      expect([...dialog()!.querySelectorAll('h3')].map(words)).toEqual([
        'iep.classSchedule.priorities.High',
        'iep.classSchedule.priorities.Normal',
        'iep.classSchedule.priorities.Low',
      ]);
      expect([...dialog()!.querySelectorAll('li')].map(words)).toEqual([
        '1 Omar Speech therapy iep.classSchedule.noRoom',
        '2 Salem Speech therapy Blue',
        '3 Noura Speech therapy iep.classSchedule.noRoom',
        '4 Ziad Speech therapy iep.classSchedule.noRoom',
      ]);
    });

    it('has a heading only for a group that has sessions, and minutes alone without a length', async () => {
      const { dialog } = await openDay({
        week: {
          ...week,
          schedule: { ...week.schedule, schoolDayMinutes: null },
          items: [itemOf('x-salem')],
        },
      });
      expect(dialog()!.querySelectorAll('h3')).toHaveLength(1);
      expect(words(dialog())).toContain('Tuesday 7 April · 300 minutes');
    });

    it('saves a move at once, keeps the focus on the session and says its new number', async () => {
      const p = await openDay();
      await p.press('up', 'x-noura');
      expect(names(p.dialog()!)).toEqual(['Omar', 'Noura', 'Salem', 'Ziad']);
      expect(document.activeElement!.id).toBe('up-x-noura');
      const sent = p.asked('PUT', '/order');
      expect(sent.request.body).toEqual({
        teacherId: mona.id,
        day: TUESDAY,
        sessionIds: ['x-omar', 'x-noura', 'x-salem', 'x-ziad'],
      });
      await vi.waitFor(() =>
        expect(words(document.querySelector('.cdk-live-announcer-element'))).toBe(
          'iep.classSchedule.day.moved Noura 2',
        ),
      );
      sent.flush(ordered('x-omar', 'x-noura', 'x-salem', 'x-ziad'));
      await p.render();
      expect(names(p.dialog()!)).toEqual(['Omar', 'Noura', 'Salem', 'Ziad']);
      p.none('PUT', '/order');
    });

    it('never leaves its priority, and the button at the end keeps the focus', async () => {
      const p = await openDay();
      const up = p.dialog()!.querySelector<HTMLElement>('[id="up-x-salem"]')!;
      expect(up.getAttribute('aria-disabled')).toBe('true');
      expect(up.getAttribute('aria-label')).toContain('Salem');
      up.focus();
      await p.press('up', 'x-salem');
      expect(document.activeElement).toBe(up);
      expectFocusNotNowOn('Salem', 'definitions.order.isFirst');
      p.none('PUT', '/order');
    });

    it('loses none of several quick taps: they go one after the other, the last with all of them', async () => {
      const three = [
        itemOf('x-salem'),
        itemOf('x-noura'),
        { ...item('x-last', omar, TUESDAY), position: 4 },
      ].map((i, at) => ({ ...i, position: at + 1 }));
      const p = await openDay({ week: { ...week, items: three } });
      await p.press('up', 'x-last');
      await p.press('up', 'x-last');
      await p.press('down', 'x-salem');
      expect(names(p.dialog()!)).toEqual(['Omar', 'Noura', 'Salem']);
      const first = p.asked('PUT', '/order');
      expect(first.request.body.sessionIds).toEqual(['x-salem', 'x-last', 'x-noura']);
      const saved = (...ids: string[]) =>
        edit({
          around: ids.map((id, at) => ({
            ...three.find((i) => i.sessionId === id)!,
            position: at + 1,
          })),
        });
      first.flush(saved('x-salem', 'x-last', 'x-noura'));
      await p.render();
      // The answer to the first tap does not undo the others on the page.
      expect(names(p.dialog()!)).toEqual(['Omar', 'Noura', 'Salem']);
      const second = p.asked('PUT', '/order');
      expect(second.request.body.sessionIds).toEqual(['x-last', 'x-noura', 'x-salem']);
      second.flush(saved('x-last', 'x-noura', 'x-salem'));
      await p.render();
      p.none('PUT', '/order');
      expect(names(p.dialog()!)).toEqual(['Omar', 'Noura', 'Salem']);
    });

    it('still saves the taps when the page is left before the answer', async () => {
      const p = await openDay();
      await p.press('up', 'x-noura');
      await p.press('down', 'x-noura');
      const first = p.asked('PUT', '/order');
      await p.router.navigateByUrl('/forbidden');
      await p.render();
      expect(first.cancelled).toBe(false);
      first.flush(ordered('x-omar', 'x-noura', 'x-salem', 'x-ziad'));
      expect(p.asked('PUT', '/order').request.body.sessionIds).toEqual([
        'x-omar',
        'x-salem',
        'x-noura',
        'x-ziad',
      ]);
    });

    it('shows the day as it is when somebody else changed it, and says so', async () => {
      const p = await openDay();
      await p.press('up', 'x-noura');
      await p.answer('PUT', '/order', { code: 'iep.class_schedule.order_outdated' }, 409);
      await p.answer('GET', '', { ...week, items: [itemOf('x-salem'), itemOf('x-noura')] });
      expect(words(p.dialog()!.querySelector('[role="alert"]'))).toBe(
        'iep.classSchedule.changedMeanwhile',
      );
      expect(names(p.dialog()!)).toEqual(['Salem', 'Noura']);
    });

    it('passes over a session that is no longer Planned, which has no buttons', async () => {
      const items = [
        itemOf('x-salem'),
        { ...itemOf('x-noura'), status: 'Complete' as const, canChange: false },
        { ...item('x-last', omar, TUESDAY), position: 4 },
      ].map((i, at) => ({ ...i, position: at + 1 }));
      const p = await openDay({ week: { ...week, items } });
      expect(p.dialog()!.querySelector('[id="up-x-noura"]')).toBeNull();
      await p.press('up', 'x-last');
      expect(p.asked('PUT', '/order').request.body.sessionIds).toEqual([
        'x-last',
        'x-noura',
        'x-salem',
      ]);
    });

    it('is only read on a day that has passed', async () => {
      const p = await openDay({}, MONDAY);
      expect(names(p.dialog()!)).toEqual(['Omar']);
      expect(p.dialog()!.querySelectorAll('.move')).toHaveLength(0);
    });
  });

  it('reads the week once more when an answer was asked for before something was saved', async () => {
    const p = await openClassSchedule({ url: `${PAGE}?by=teacher` });
    await p.click(p.el.querySelector(`#day-${mona.id}-${TUESDAY}`));
    await p.click(p.dialog()!.querySelector('[id="up-x-noura"]'));
    await p.answer('PUT', '/order', { code: 'iep.class_schedule.order_outdated' }, 409);
    const old = p.asked('GET');
    await p.click(p.dialog()!.querySelector('[id="up-x-noura"]'));
    old.flush(week);
    await p.render();
    p.none('GET');
    await p.answer('PUT', '/order', edit({}));
    expect(p.asked('GET').request.params.has('week')).toBe(false);
  });

  it('drops the column of a free day once nothing stands on it any more', async () => {
    const friday = '2026-04-03';
    const extra = {
      date: friday,
      isSchoolDay: false,
      dayOffNameAr: null,
      dayOffNameEn: null,
      isPast: true,
    };
    const p = await openClassSchedule({
      url: GRADE_1,
      week: {
        ...week,
        days: [extra, ...DAYS],
        items: [{ ...itemOf('x-salem'), day: friday }],
      },
    });
    expect(p.el.querySelectorAll('thead th')).toHaveLength(7);
    await p.click(p.session('x-salem'));
    await p.answer('GET', '/days', [choice('v')]);
    await p.click(p.buttonIn(p.dialog()!, 'iep.classSchedule.session.remove'));
    await p.answer('DELETE', '/places/x-salem', edit({ student: salem }));
    await p.dialogGone();
    expect(words(p.el.querySelectorAll('thead th')[1])).toContain('Sunday');
    expect(SUNDAY).toBe(DAYS[0].date);
  });
});
