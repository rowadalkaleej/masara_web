import { isNavVisible } from '@core';
import { ScheduleWeek } from './data-access/class-schedule-models';
import { IP } from './data-access/permissions';
import { IEP_NAV_ITEMS } from './iep.navigation';
import { PAGE, SCHEDULE, openClassSchedule, words } from './testing/open-class-schedule';
import {
  MONDAY,
  SUNDAY,
  THURSDAY,
  TUESDAY,
  WEDNESDAY,
  approved,
  header,
  noura,
  salem,
  week,
} from './testing/schedule-data';

const LEFT = 'iep.classSchedule.left';
const COMPLETE = 'iep.classSchedule.complete';
const withHeader = (extra: Partial<ScheduleWeek['schedule']>): ScheduleWeek => ({
  ...week,
  schedule: { ...header, ...extra },
});

describe('the Class Schedule', () => {
  /** Tuesday 7 April 2026. */
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-04-07T08:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  describe('who opens it', () => {
    it('is in the menu and opens for who holds the permission', async () => {
      const item = IEP_NAV_ITEMS.find((i) => i.route === PAGE)!;
      const viewer = (held: boolean) => ({
        hasPermission: (p: readonly string[]) => held && p.includes(IP.classSchedulesManage),
        hasPermissionAny: () => false,
        isSupervisor: () => true,
        hasRole: () => true,
      });
      expect(isNavVisible(item, viewer(true))).toBe(true);
      expect(isNavVisible(item, viewer(false))).toBe(false);

      const { router } = await openClassSchedule();
      expect(router.url).toBe(PAGE);
    });

    it('is refused to everybody else before anything is asked', async () => {
      const { router, http } = await openClassSchedule({ permissions: [] });
      expect(router.url).toBe('/forbidden');
      http.expectNone(SCHEDULE);
    });

    it('asks for a branch when none is active', async () => {
      const { el, http } = await openClassSchedule({ hasBranch: false });
      expect(words(el.querySelector('app-empty-state'))).toContain('iep.classSchedule.noBranch');
      http.expectNone(SCHEDULE);
    });

    it('reads the week of the other branch after a switch, and shows nothing of the first', async () => {
      const { el, http, context, render } = await openClassSchedule();
      expect(el.textContent).toContain('Omar');
      // Without keeping the choice for the next spec.
      context.setActiveBranch('jed');
      await render();
      expect(el.textContent).not.toContain('Omar');
      expect(el.querySelector('app-skeleton [role=status]')!.textContent).toBe('common.loading');
      http
        .expectOne('/api/v1/iep/branches/jed/class-schedule')
        .flush({ ...week, students: [], items: [], grades: [] });
      await render();
      expect(words(el.querySelector('app-empty-state'))).toBe('iep.classSchedule.empty');
    });
  });

  describe('the week and the address', () => {
    it('says the dates and the state of the week', async () => {
      const { el } = await openClassSchedule();
      expect(words(el.querySelector('h2'))).toBe('iep.sessions.week.dates 05/04/2026 09/04/2026');
      expect(words(el.querySelector('app-schedule-state'))).toBe('iep.classSchedule.states.Draft');
    });

    it('turns from week to week in the address, also twice before the first is there, and back', async () => {
      const { asked, button, click, http, router, render } = await openClassSchedule();
      await click(button('iep.sessions.week.next'));
      await click(button('iep.sessions.week.next'));
      expect(router.url).toBe(`${PAGE}?week=2026-04-19`);
      const requests = http.match((r) => r.url === SCHEDULE);
      expect(requests.map((r) => [r.request.params.get('week'), r.cancelled])).toEqual([
        ['2026-04-12', true],
        ['2026-04-19', false],
      ]);
      await click(button('iep.sessions.week.previous'));
      expect(asked('GET').request.params.get('week')).toBe('2026-04-12');
      await click(button('iep.sessions.week.now'));
      expect(router.url).toBe(PAGE);
      expect(asked('GET').request.params.has('week')).toBe(false);
      await router.navigateByUrl(`${PAGE}?week=2026-04-12&grade=g1`);
      await render();
      expect(asked('GET').request.params.get('week')).toBe('2026-04-12');
    });

    it.each(['tomorrow', '2026-02-31', '1999-01-01'])(
      'opens the week of today for "%s" in the address',
      async (day) => {
        const { asked } = await openClassSchedule({ url: `${PAGE}?week=${day}`, week: null });
        expect(asked('GET').request.params.has('week')).toBe(false);
      },
    );

    it('keeps the view, the tab and the filters of the address', async () => {
      const { el } = await openClassSchedule({
        url: `${PAGE}?by=teacher&grade=g1&teacher=t-mona&program=p-regular`,
      });
      const shown = (id: string) => words(el.querySelector(`#schedule-${id}`));
      expect([shown('program'), shown('grade'), shown('teacher')]).toEqual([
        'Regular',
        'Grade 1',
        'Mona',
      ]);
      expect(el.querySelector('app-teacher-week')).not.toBeNull();
    });

    it('says in each filter that nothing is chosen', async () => {
      const { el } = await openClassSchedule({ url: `${PAGE}?by=teacher` });
      expect(
        ['program', 'grade', 'teacher'].map((id) => words(el.querySelector(`#schedule-${id}`))),
      ).toEqual([
        'iep.classSchedule.filters.allPrograms',
        'iep.classSchedule.filters.allGrades',
        'iep.classSchedule.filters.allTeachers',
      ]);
    });

    it('says that the week could not be read, and reads it again', async () => {
      const { answer, el, button, click } = await openClassSchedule({ week: null });
      await answer('GET', '', {}, 503);
      expect(words(el.querySelector('[role="alert"]'))).toBe('common.loadFailed');
      await click(button('common.retry'));
      await answer('GET', '', week);
      expect(el.querySelector('table')).not.toBeNull();
    });
  });

  describe('the register', () => {
    it('has a tab for each Grade in the order of the answer and one without a class, with what is left', async () => {
      const { el } = await openClassSchedule();
      const tabs = [...el.querySelectorAll('[role="tab"]')];
      expect(tabs.map(words)).toEqual([
        `Grade 2 2 ${LEFT}.other 2`,
        `Grade 1 1 ${LEFT}.one 1`,
        'iep.classSchedule.withoutClass',
      ]);
      expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    });

    it('draws the students of one tab only, and says of each what is left', async () => {
      const { click, el, heads, router } = await openClassSchedule();
      expect(heads()).toEqual([`Omar ${LEFT}.other 2`]);
      await click(el.querySelectorAll('[role="tab"]')[1]);
      expect(router.url).toBe(`${PAGE}?grade=g1`);
      expect(heads()).toEqual([`Salem ${LEFT}.one 1`, `Noura ${COMPLETE}`]);
    });

    it('has no tab for those without a class when everybody has one', async () => {
      const { el } = await openClassSchedule({
        week: { ...week, students: week.students.filter((s) => s.gradeId) },
      });
      expect(el.querySelectorAll('[role="tab"]')).toHaveLength(2);
    });

    it('shows no more than the names of the services, below each other, each in its colour', async () => {
      const { el, session } = await openClassSchedule({ url: `${PAGE}?grade=g1` });
      const cells = [...el.querySelectorAll('tbody tr:first-child td')];
      expect(cells.map(words)).toEqual(['', '', 'Motor skills Speech therapy', '', '']);
      const table = words(el.querySelector('table'));
      for (const hidden of ['45', '300', 'Mona', 'Rami', 'Blue', 'priorit']) {
        expect(table).not.toContain(hidden);
      }
      // By the place of the service among those of the week by name.
      expect(session('x-motor')!.classList).toContain('service-1');
      expect(session('x-salem')!.classList).toContain('service-2');
    });

    it('says to screen readers what the edge, the lock and the icon say', async () => {
      const { session, click, el } = await openClassSchedule();
      const label = (id: string) => session(id)!.getAttribute('aria-label');
      expect(label('x-omar-old')).toContain('iep.sessions.statuses.Complete');
      expect(session('x-omar-old')!.querySelector('mat-icon')).not.toBeNull();
      await click(el.querySelectorAll('[role="tab"]')[1]);
      expect(label('x-salem')).toBe(
        'iep.classSchedule.cell.also iep.classSchedule.cell.session Speech therapy Salem Tuesday 7 April iep.classSchedule.cell.draft',
      );
      expect(session('x-salem')!.classList).toContain('draft');
      // Its day was set from the IEP, so it is in force in the draft week too.
      expect(label('x-motor')).not.toContain('cell.draft');
      expect(session('x-motor')!.classList).not.toContain('draft');
      expect(label('x-problem')).toContain('iep.classSchedule.cell.problem');
      expect(session('x-problem')!.querySelector('mat-icon')).not.toBeNull();
    });

    it('says once in the head of a column why nothing goes there, and offers nothing below it', async () => {
      const { el, cell } = await openClassSchedule({ url: `${PAGE}?grade=g1` });
      const heads = [...el.querySelectorAll('thead th')].slice(1).map(words);
      expect(heads).toEqual([
        'Sunday 5 Apr iep.classSchedule.past',
        'Monday 6 Apr iep.classSchedule.past',
        'Tuesday 7 Apr',
        'Wednesday 8 Apr iep.sessions.week.dayOff: Founding day',
        'Thursday 9 Apr',
      ]);
      for (const day of [SUNDAY, MONDAY, WEDNESDAY]) expect(cell(salem.id, day)).toBeNull();
      expect(cell(salem.id, THURSDAY)!.getAttribute('aria-label')).toBe(
        'iep.classSchedule.cell.place Salem Thursday 9 April',
      );
      // A day that has a session takes another service too.
      expect(cell(salem.id, TUESDAY)).not.toBeNull();
    });

    it('is a table with heads that scrolls by itself', async () => {
      const { el } = await openClassSchedule();
      const table = el.querySelector('.scroll > table')!;
      expect(table.querySelector('caption')).not.toBeNull();
      expect(table.querySelectorAll('thead th[scope="col"]')).toHaveLength(6);
      expect(table.querySelectorAll('tbody th[scope="row"]')).toHaveLength(1);
      for (const button of table.querySelectorAll('button')) {
        expect(button.getAttribute('aria-label')).toBeTruthy();
      }
    });

    it.each([
      // An absence or a day off has a day of its own, so a week that is over does not stop it.
      [
        'a week that is over',
        { week: withHeader({ isOver: true }) },
        'iep.classSchedule.isOver',
        true,
      ],
      ['an inactive branch', { isActive: false }, 'iep.classSchedule.branchInactive', false],
    ])('is only read in %s', async (_, options, says, hasTimeOff) => {
      const { el, button, session } = await openClassSchedule({
        url: `${PAGE}?grade=g1`,
        permissions: [
          IP.classSchedulesManage,
          'education.branch_calendar.manage',
          'iep.absences.manage',
        ],
        ...options,
      });
      expect(words(el)).toContain(says);
      expect(session('x-salem')).not.toBeNull();
      expect(el.querySelectorAll('.add')).toHaveLength(0);
      expect(button('iep.classSchedule.approve.open')).toBeUndefined();
      expect(!!button('education.scheduling.addTimeOff')).toBe(hasTimeOff);
    });

    it('stays small with 150 students', async () => {
      const many = Array.from({ length: 150 }, (_, i) => ({
        ...noura,
        id: `n${i}`,
        gradeId: `g${1 + (i % 2)}`,
      }));
      const { el } = await openClassSchedule({ week: { ...week, students: many, items: [] } });
      expect(el.querySelectorAll('tbody tr')).toHaveLength(75);
    });
  });

  describe('the filters', () => {
    it('leave the students who have a session or a service with the teacher', async () => {
      const { choose, heads, router, el } = await openClassSchedule();
      expect(el.querySelector('#schedule-grade')).toBeNull();
      await choose('schedule-teacher', 'Rami');
      expect(router.url).toBe(`${PAGE}?teacher=t-rami`);
      // Only Grade 1 has one, so its tab is the one that is left.
      expect([...el.querySelectorAll('[role="tab"]')].map(words)).toEqual([
        `Grade 1 1 ${LEFT}.one 1`,
      ]);
      expect(heads()).toEqual([`Salem ${LEFT}.one 1`]);
    });

    it('leave the students of a programme', async () => {
      const { choose, el } = await openClassSchedule();
      await choose('schedule-program', 'Regular');
      expect(words(el.querySelector('nav'))).not.toContain('withoutClass');
    });

    it('have one Grade for the tab and the week by teacher', async () => {
      const { click, el, heads, buttonIn, router } = await openClassSchedule({
        url: `${PAGE}?grade=g2`,
      });
      await click(buttonIn(el, 'iep.classSchedule.by.teachers'));
      expect(router.url).toBe(`${PAGE}?grade=g2&by=teacher`);
      expect(words(el.querySelector('#schedule-grade'))).toBe('Grade 2');
      expect(heads()).toEqual(['Mona']);
    });

    it('ignore what this week does not have', async () => {
      const { heads } = await openClassSchedule({ url: `${PAGE}?grade=gone&teacher=gone` });
      expect(heads()).toEqual([`Omar ${LEFT}.other 2`]);
    });
  });

  describe('by teacher', () => {
    it('has the number of sessions of each day, what is full and who is absent', async () => {
      const { el, heads } = await openClassSchedule({ url: `${PAGE}?by=teacher` });
      expect(heads()).toEqual(['Rami', 'Mona']);
      const rows = [...el.querySelectorAll('tbody tr')].map((tr) =>
        [...tr.querySelectorAll('td')].map(words),
      );
      expect(rows).toEqual([
        ['—', '—', 'iep.sessionCount.one 1', '—', 'iep.classSchedule.day.absent'],
        [
          '—',
          'iep.sessionCount.one 1',
          'iep.sessionCount.other 4 iep.classSchedule.day.full',
          '—',
          'iep.sessionCount.one 1 iep.classSchedule.day.absent',
        ],
      ]);
    });

    it('calls no day full while the branch has no school day length', async () => {
      const { el } = await openClassSchedule({
        url: `${PAGE}?by=teacher`,
        week: withHeader({ schoolDayMinutes: null }),
      });
      expect(words(el.querySelector('table'))).not.toContain('day.full');
    });
  });

  it('says in one line that daily totals are not checked, with the way to the setting', async () => {
    const without = await openClassSchedule({ week: withHeader({ schoolDayMinutes: null }) });
    expect(words(without.el)).toContain('iep.classSchedule.noLength');
    const link = [...without.el.querySelectorAll('a')].find((a) =>
      words(a).includes('iep.classSchedule.setLength'),
    )!;
    expect(link.getAttribute('href')).toBe('/education/scheduling-settings');
  });

  it('says nothing of the school day length when it is set', async () => {
    const { el } = await openClassSchedule();
    expect(words(el)).not.toContain('iep.classSchedule.noLength');
  });

  it('says who approved the week and when, and has no button for it any more', async () => {
    const { el, button } = await openClassSchedule({ week: approved });
    expect(words(el)).toContain('iep.classSchedule.approvedBy Huda 05/04/2026 09:12');
    expect(button('iep.classSchedule.approve.open')).toBeUndefined();
    expect(words(el.querySelector('app-schedule-state'))).toBe('iep.classSchedule.states.Approved');
  });

  describe('the month', () => {
    const MONTH = {
      today: TUESDAY,
      days: Array.from({ length: 30 }, (_, i) => {
        const date = `2026-04-${String(i + 1).padStart(2, '0')}`;
        const weekday = new Date(date).getUTCDay();
        return {
          date,
          isSchoolDay: weekday < 5,
          dayOffNameAr: date === WEDNESDAY ? 'يوم التأسيس' : null,
          dayOffNameEn: date === WEDNESDAY ? 'Founding day' : null,
          sessions: date === TUESDAY ? 3 : 0,
        };
      }),
      weeks: ['2026-03-29', SUNDAY, '2026-04-12', '2026-04-19', '2026-04-26'].map(
        (startDate, i) => ({
          startDate,
          endDate: new Date(Date.parse(startDate) + 4 * 86_400_000).toISOString().slice(0, 10),
          state: (['Approved', 'Draft', 'None', 'None', 'None'] as const)[i],
          isOver: i === 0,
          draftPlaces: i === 1 ? 2 : 0,
        }),
      ),
    };

    it('has each day with its sessions, the days off, and each week with where it stands', async () => {
      const { answer, el } = await openClassSchedule({ url: `${PAGE}?view=month` });
      expect(el.querySelector('app-skeleton [role=status]')!.textContent).toBe('common.loading');
      await answer('GET', '/months/2026-04', MONTH);
      expect(words(el.querySelector('h2'))).toBe('April 2026');
      // No column for a day of the week without school.
      expect([...el.querySelectorAll('thead th')].map(words)).toEqual([
        'iep.classSchedule.month.week',
        'Sunday',
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
      ]);
      const [first, second] = [...el.querySelectorAll('tbody tr')].map((tr) =>
        [...tr.children].map(words),
      );
      expect(first).toEqual([
        'iep.classSchedule.month.open 29/03/2026 02/04/2026 iep.classSchedule.states.Approved iep.classSchedule.month.isOver',
        '',
        '',
        '',
        '1 Apr —',
        '2 Apr —',
      ]);
      expect(second).toEqual([
        'iep.classSchedule.month.open 05/04/2026 09/04/2026 iep.classSchedule.states.Draft iep.classSchedule.month.draft.other 2',
        '5 Apr —',
        '6 Apr —',
        '7 Apr iep.sessionCount.other 3',
        '8 Apr Founding day',
        '9 Apr —',
      ]);
    });

    it('turns, and a tap opens the week', async () => {
      const { answer, asked, button, click, el, router } = await openClassSchedule({
        url: `${PAGE}?view=month&by=teacher`,
      });
      await click(button('iep.classSchedule.month.next'));
      expect(router.url).toContain('month=2026-05');
      asked('GET', '/months/2026-05').flush({ ...MONTH, weeks: [] });
      await click(button('iep.classSchedule.month.now'));
      await answer('GET', '/months/2026-04', MONTH);
      await click(el.querySelectorAll('tbody tr')[2].querySelector('th a'));
      expect(router.url).toBe(`${PAGE}?by=teacher&week=2026-04-12`);
      expect(asked('GET').request.params.get('week')).toBe('2026-04-12');
    });

    it('is that of the week that was shown', async () => {
      const { asked, buttonIn, click, el } = await openClassSchedule();
      await click(buttonIn(el, 'iep.classSchedule.view.month'));
      asked('GET', '/months/2026-04');
    });
  });
});
