import { ScheduleHeader, ScheduleWeek } from './data-access/class-schedule-models';
import { OpenOptions, PAGE, openClassSchedule, words } from './testing/open-class-schedule';
import {
  SUNDAY,
  approved,
  approvedHeader,
  edit,
  header,
  salem,
  week,
} from './testing/schedule-data';

const PLACED = 'iep.classSchedule.planned';
const LEFT = 'iep.classSchedule.approve.left';
const COPY = 'iep.classSchedule.nextStep.copy.do';
const FILL = 'iep.classSchedule.nextStep.fill.do';
const CHOOSE = 'iep.classSchedule.nextStep.choose';
const APPROVE = 'iep.classSchedule.approve.open';

const withHeader = (extra: Partial<ScheduleHeader>, of: ScheduleWeek = week): ScheduleWeek => ({
  ...of,
  schedule: { ...of.schedule, ...extra },
});
/** Nothing stands in it, and three sessions are left. */
const emptyWeek = (nextStep: ScheduleHeader['nextStep']): ScheduleWeek => ({
  ...week,
  schedule: { ...header, state: 'None', version: null, nextStep },
  items: [],
});

describe('the next step of the Class Schedule', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-04-07T08:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  async function open(shown: ScheduleWeek, options: OpenOptions = {}) {
    const p = await openClassSchedule({ url: `${PAGE}?grade=g1`, week: shown, ...options });
    const box = () => p.el.querySelector('.next-step');
    return { ...p, box, boxButtons: () => [...(box()?.querySelectorAll('button') ?? [])] };
  }

  it.each([
    ['copying the week before', emptyWeek('CopyPreviousWeek'), COPY, 'nextStep.copy.what'],
    ['filling the week', emptyWeek('Fill'), FILL, 'nextStep.fill.what'],
    [
      'choosing the remaining days, with how many',
      week,
      CHOOSE,
      'approve.left iep.sessionCount.other 3',
    ],
    ['approving', withHeader({ nextStep: 'Approve' }), APPROVE, 'approve.noneLeft'],
  ])('is %s: one sentence and one gold button', async (_, shown, button, sentence) => {
    const p = await open(shown);
    expect(words(p.box()!.querySelector('p'))).toBe(`iep.classSchedule.${sentence}`);
    expect(p.box()!.querySelectorAll('.gold')).toHaveLength(1);
    expect(words(p.box()!.querySelector('.gold'))).toBe(button);
    expect(p.el.querySelectorAll('app-page-header button')).toHaveLength(0);
  });

  it.each([
    ['is approved with every session placed', withHeader({ nextStep: null }, approved), {}],
    ['is over', withHeader({ isOver: true, nextStep: null }), {}],
    ['is of an inactive branch', week, { isActive: false }],
  ])('has no box when the week %s', async (_, shown, options) => {
    const p = await open(shown, options);
    expect(p.session('x-salem')).not.toBeNull();
    expect(p.box()).toBeNull();
  });

  it('still lets the week be approved while sessions have no day, as a quiet second action', async () => {
    const p = await open(week);
    const [, second] = p.boxButtons();
    expect(p.boxButtons()).toHaveLength(2);
    expect(words(second)).toBe(APPROVE);
    expect(second.classList).not.toContain('gold');
    await p.click(second);
    expect(words(p.dialog())).toContain('iep.classSchedule.approve.left iep.sessionCount.other 3');
  });

  it.each(['CopyPreviousWeek', 'Fill'] as const)(
    'offers no approval of an empty week that can still be planned at once (%s)',
    async (step) => {
      const p = await open(emptyWeek(step));
      expect(p.boxButtons()).toHaveLength(1);
    },
  );

  it('offers no approval of a week that is approved, only the days that are left', async () => {
    const p = await open({ ...approved, schedule: approvedHeader });
    expect(p.boxButtons().map(words)).toEqual([CHOOSE]);
  });

  describe.each([
    ['copying', 'CopyPreviousWeek', COPY, '/copy'],
    ['filling', 'Fill', FILL, '/fill'],
  ] as const)('%s', (_, step, button, path) => {
    it('is sent once, shows the draft, and says how many were placed and how many are left', async () => {
      const p = await open(emptyWeek(step));
      p.button(button)!.focus();
      p.button(button)!.click();
      p.button(button)!.click();
      await p.render();
      const sent = p.asked('POST', path);
      expect(sent.request.params.toString()).toBe(`week=${SUNDAY}`);
      expect(sent.request.body).toBeNull();
      sent.flush({ week, placed: 6, notPlaced: 3 });
      await p.render();
      expect(p.session('x-salem')).not.toBeNull();
      expect(words(p.el.querySelector('app-planned-count'))).toBe(
        `${PLACED} iep.sessionCount.other 6 ${LEFT} iep.sessionCount.other 3`,
      );
      expect(p.el.querySelector('app-planned-count')!.closest('[role="status"]')).not.toBeNull();
      // The same button now has the next step, and the focus is still on it.
      expect(words(document.activeElement)).toBe(CHOOSE);
      p.none('GET');
    });

    it.each([
      [409, 'iep.class_schedule.not_empty', 'iep.errors.class_schedule.not_empty'],
      [409, 'iep.class_schedule.nothing_to_copy', 'iep.errors.class_schedule.nothing_to_copy'],
      [409, 'iep.class_schedule.can_copy', 'iep.errors.class_schedule.can_copy'],
      [409, 'iep.class_schedule.week_over', 'iep.errors.class_schedule.week_over'],
      [503, 'x', 'errors.unavailable'],
    ])('reads the week again after a refusal %s %s, and says why', async (status, code, says) => {
      const p = await open(emptyWeek(step));
      await p.click(p.button(button));
      await p.answer('POST', path, { code }, status);
      await p.answer('GET', '', week);
      expect(words(p.el.querySelector('[role="alert"]'))).toBe(says);
      expect(p.session('x-salem')).not.toBeNull();
      expect(words(p.box()!.querySelector('.gold'))).toBe(CHOOSE);
      expect(p.el.querySelector('app-planned-count')).toBeNull();
    });
  });

  it('says that nothing is left when everything was placed, until the week changes', async () => {
    const p = await open(emptyWeek('CopyPreviousWeek'));
    await p.click(p.button(COPY));
    const full = withHeader({ nextStep: 'Approve' });
    await p.answer('POST', '/copy', { week: full, placed: 1, notPlaced: 0 });
    expect(words(p.el.querySelector('app-planned-count'))).toBe(
      `${PLACED} iep.sessionCount.one 1 iep.classSchedule.approve.noneLeft`,
    );
    await p.click(p.session('x-salem'));
    await p.click(p.buttonIn(p.dialog()!, 'iep.classSchedule.session.remove'));
    await p.answer('DELETE', '/places/x-salem', edit({ student: salem }));
    await p.dialogGone();
    expect(p.el.querySelector('app-planned-count')).toBeNull();
  });

  it('says nothing about a copy in a week to which the person turned meanwhile', async () => {
    const p = await open(emptyWeek('CopyPreviousWeek'));
    await p.click(p.button(COPY));
    const sent = p.asked('POST', '/copy');
    await p.router.navigateByUrl(`${PAGE}?week=2026-04-12`);
    await p.render();
    const other = withHeader({ startDate: '2026-04-12', endDate: '2026-04-16' }, emptyWeek('Fill'));
    await p.answer('GET', '', other);
    sent.flush({ week, placed: 6, notPlaced: 3 });
    await p.render();
    for (const again of p.http.match((r) => r.method === 'GET')) again.flush(other);
    await p.render();
    expect(p.el.querySelector('app-planned-count')).toBeNull();
    expect(p.button(FILL)).toBeDefined();
  });
});
