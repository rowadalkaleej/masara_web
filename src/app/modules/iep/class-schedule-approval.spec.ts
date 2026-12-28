import { ScheduleChange } from './data-access/class-schedule-models';
import { OpenOptions, PAGE, openClassSchedule, words } from './testing/open-class-schedule';
import { pageOf } from './testing/session-data';
import {
  MONDAY,
  SUNDAY,
  THURSDAY,
  TUESDAY,
  approved,
  edit,
  header,
  huda,
  mona,
  noura,
  rami,
  salem,
  week,
} from './testing/schedule-data';

const APPROVE = 'iep.classSchedule.approve.open';

describe('approving the Class Schedule', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-04-07T08:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  async function ask(options: OpenOptions = {}) {
    const p = await openClassSchedule(options);
    await p.click(p.button(APPROVE));
    return { ...p, send: () => p.click(p.buttonIn(p.dialog()!, APPROVE)) };
  }

  it('says how many sessions and teachers, how many are left, and that each teacher is told', async () => {
    const { dialog, el } = await ask();
    const text = words(dialog());
    // Without the one that is Complete.
    expect(text).toContain(
      'iep.classSchedule.approve.message iep.sessionCount.other 6 iep.classSchedule.teacherCount.other 2',
    );
    expect(text).toContain('iep.classSchedule.approve.left iep.sessionCount.other 3');
    expect(text).toContain('iep.classSchedule.approve.told');
    // The one gold button of the page is in the box with the next step.
    expect(el.querySelectorAll('app-page-header button')).toHaveLength(0);
    expect(el.querySelectorAll('.gold')).toHaveLength(1);
  });

  it('sends the version that was seen, and shows the approved week', async () => {
    const p = await ask();
    await p.send();
    const sent = p.asked('POST', '/approve');
    expect(sent.request.params.get('week')).toBe(SUNDAY);
    expect(sent.request.headers.get('If-Match')).toBe('"5"');
    sent.flush(approved);
    await p.dialogGone();
    expect(p.button(APPROVE)).toBeUndefined();
    expect(words(p.el)).toContain('iep.classSchedule.approvedBy Huda');
    expect(p.toasts()).toEqual(['iep.classSchedule.approve.done']);
    expect(p.el.querySelectorAll('.session.draft')).toHaveLength(0);
    p.none('GET');
  });

  it('approves a week without anything, which has no version', async () => {
    const empty = {
      ...week,
      items: [],
      schedule: { ...header, state: 'None' as const, version: null },
    };
    const p = await ask({ week: empty });
    expect(words(p.dialog())).toContain('iep.classSchedule.approve.nothing');
    expect(words(p.dialog())).not.toContain('iep.classSchedule.approve.told');
    await p.send();
    expect(p.asked('POST', '/approve').request.headers.has('If-Match')).toBe(false);
  });

  it('lists what stands in the way when the API refuses, and each opens its session', async () => {
    const p = await ask({ url: `${PAGE}?grade=g1` });
    await p.send();
    const problems = [
      {
        sessionId: 'x-problem',
        studentId: noura.id,
        day: THURSDAY,
        code: 'iep.sessions.teacher_absent',
      },
      { sessionId: 'gone', studentId: 'gone', day: TUESDAY, code: 'iep.sessions.room_full' },
    ];
    const body = { code: 'iep.class_schedule.has_problems', problems };
    await p.answer('POST', '/approve', body, 409);
    await p.answer('GET', '', week);
    expect([...p.dialog()!.querySelectorAll('li')].map(words)).toEqual([
      'iep.classSchedule.approve.problem Speech therapy Noura Thursday 9 April iep.classSchedule.problems.absent',
      'Tuesday 7 April iep.classSchedule.problems.roomFull',
    ]);
    expect(p.buttonIn(p.dialog()!, APPROVE)).toBeUndefined();
    await p.click(p.buttonIn(p.dialog()!, 'Noura'));
    for (let i = 0; i < 50 && !words(p.dialog()).includes('session.day'); i++) await p.render();
    expect(p.asked('GET', '/days').request.params.get('sessionId')).toBe('x-problem');
  });

  it('asks again with the newest week when somebody else changed it', async () => {
    const p = await ask({ url: `${PAGE}?grade=g1` });
    await p.send();
    await p.answer('POST', '/approve', { code: 'common.concurrency_conflict' }, 409);
    await p.answer('GET', '', { ...week, items: [], schedule: { ...header, version: 9 } });
    expect(words(p.dialog()!.querySelector('[role="alert"]'))).toBe(
      'iep.classSchedule.changedMeanwhile',
    );
    expect(words(p.dialog())).toContain('iep.classSchedule.approve.nothing');
    expect(p.router.url).toBe(`${PAGE}?grade=g1`);
    await p.send();
    expect(p.asked('POST', '/approve').request.headers.get('If-Match')).toBe('"9"');
  });

  it('does not take the version of what somebody else did for its own, and reads the week again', async () => {
    const p = await openClassSchedule({ url: `${PAGE}?grade=g1` });
    await p.click(p.session('x-salem'));
    await p.click(p.buttonIn(p.dialog()!, 'iep.classSchedule.session.remove'));
    const removed = edit({ schedule: { ...header, version: 8 }, versionBefore: 7 });
    await p.answer('DELETE', '/places/x-salem', removed);
    // Until the week is there again, an approval is of the one that was seen.
    await p.click(p.button(APPROVE));
    await p.click(p.buttonIn(p.dialog()!, APPROVE));
    expect(p.asked('POST', '/approve').request.headers.get('If-Match')).toBe(`"${header.version}"`);
    p.asked('GET', '');
  });

  it('says that somebody else approved it', async () => {
    const p = await ask();
    await p.send();
    await p.answer('POST', '/approve', { code: 'iep.class_schedule.already_approved' }, 409);
    await p.answer('GET', '', approved);
    await p.dialogGone();
    expect(words(p.el.querySelector('.alert'))).toBe('iep.errors.class_schedule.already_approved');
    expect(p.button(APPROVE)).toBeUndefined();
  });

  describe('the log', () => {
    const plan = (day: string | null, room: string | null = null) => ({
      day,
      room,
      priority: 'Normal' as const,
    });
    const change = (id: string, extra: Partial<ScheduleChange>): ScheduleChange => ({
      id,
      kind: 'Changed',
      by: huda,
      at: '2026-04-07T06:30:00Z',
      teacher: mona,
      orderedDay: null,
      sessionId: 'x-salem',
      student: salem,
      service: { ar: 'علاج النطق', en: 'Speech therapy' },
      number: 1,
      before: plan(TUESDAY),
      after: plan(THURSDAY),
      teacherBefore: null,
      ...extra,
    });
    const NONE = {
      sessionId: null,
      student: null,
      service: null,
      number: null,
      before: null,
      after: null,
    };

    it('says who, when, and from what to what, in pages', async () => {
      const p = await openClassSchedule({ week: approved });
      await p.click(p.button('iep.classSchedule.changes.open'));
      const first = p.asked('GET', '/changes');
      expect(first.request.params.toString()).toBe(`week=${SUNDAY}&page=1&pageSize=20`);
      const items = [
        change('c1', { after: { ...plan(THURSDAY, 'Red'), priority: 'High' } }),
        change('c2', { kind: 'OrderChanged', orderedDay: TUESDAY, ...NONE }),
        change('c3', { kind: 'Removed', before: plan(MONDAY), after: plan(null) }),
        change('c4', { kind: 'Placed', before: plan(null), after: plan(TUESDAY, 'Blue') }),
        change('c5', { kind: 'Removed', before: plan(MONDAY), after: plan('2026-04-12') }),
      ];
      first.flush(pageOf(items, 6));
      await p.render();
      const lines = [...p.dialog()!.querySelectorAll('li')].map((li) =>
        [...li.querySelectorAll('p')].map(words),
      );
      expect(lines[0]).toEqual([
        'Salem · Speech therapy · iep.sessions.numberAlone 1',
        'iep.classSchedule.changes.moved Tuesday 7 April Thursday 9 April',
        'iep.classSchedule.changes.room iep.classSchedule.noRoom Red',
        'iep.classSchedule.changes.priority iep.classSchedule.priorities.Normal iep.classSchedule.priorities.High',
        'iep.classSchedule.changes.teacher',
        'iep.classSchedule.changes.byAt Huda 07/04/2026 09:30',
      ]);
      expect(lines[1][0]).toBe('iep.classSchedule.changes.order Mona Tuesday 7 April');
      expect(lines[2][1]).toBe('iep.classSchedule.changes.removed Monday 6 April');
      expect(lines[3].slice(1, 3)).toEqual([
        'iep.classSchedule.changes.placed Tuesday 7 April',
        'iep.classSchedule.changes.inRoom',
      ]);
      expect(lines[4][1]).toBe('iep.classSchedule.changes.movedOut Monday 6 April Sunday 12 April');

      await p.click(p.buttonIn(p.dialog()!, 'iep.classSchedule.changes.more'));
      const second = p.asked('GET', '/changes');
      expect(second.request.params.get('page')).toBe('2');
      second.flush(pageOf([change('c6', {})], 6));
      await p.render();
      expect(p.dialog()!.querySelectorAll('li')).toHaveLength(6);
      expect(p.buttonIn(p.dialog()!, 'iep.classSchedule.changes.more')).toBeUndefined();
    });

    it('says from whom to whom a session went that kept its day', async () => {
      const p = await openClassSchedule({ week: approved });
      await p.click(p.button('iep.classSchedule.changes.open'));
      const changed = change('c1', {
        ...{ kind: 'TeacherChanged', before: plan(TUESDAY), after: plan(TUESDAY) },
        ...{ teacher: rami, teacherBefore: mona },
      });
      await p.answer('GET', '/changes', pageOf([changed]));
      expect([...p.dialog()!.querySelectorAll('li p')].map(words).slice(1, 3)).toEqual([
        'iep.classSchedule.changes.on Tuesday 7 April',
        'iep.classSchedule.changes.teacherChanged Mona Rami',
      ]);
    });

    it('says that nothing changed, and is not there in a draft', async () => {
      const p = await openClassSchedule({ week: approved });
      await p.click(p.button('iep.classSchedule.changes.open'));
      await p.answer('GET', '/changes', pageOf([]));
      expect(words(p.dialog())).toContain('iep.classSchedule.changes.empty');
    });

    it('is not there in a draft', async () => {
      const { button } = await openClassSchedule();
      expect(button('iep.classSchedule.changes.open')).toBeUndefined();
    });
  });
});
