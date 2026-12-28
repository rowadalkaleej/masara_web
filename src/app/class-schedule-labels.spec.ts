import { PRIORITIES, ScheduleChange } from '@modules/iep/data-access/class-schedule-models';
import { PAGE, openClassSchedule, words } from '@modules/iep/testing/open-class-schedule';
import {
  MONDAY,
  THURSDAY,
  TUESDAY,
  approved,
  header,
  huda,
  mona,
  noura,
  omar,
  salem,
  week,
} from '@modules/iep/testing/schedule-data';
import arRoot from '../../public/i18n/ar.json';
import enRoot from '../../public/i18n/en.json';
import arIep from '../../public/i18n/iep/ar.json';
import enIep from '../../public/i18n/iep/en.json';

const arabic = { language: 'ar' as const, translations: { ...arRoot, iep: arIep } };
const english = { language: 'en' as const, translations: { ...enRoot, iep: enIep } };
type Language = typeof arabic | typeof english;

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(iep|common|errors|validation)\.\w|[{}]|undefined|null/;
/** Digits are Western in both languages. */
const EASTERN = /[\u0660-\u0669\u06F0-\u06F9]/;

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('the Class Schedule, with the real translations', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-04-07T08:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  function expectClean(root: Element) {
    expect(root.textContent).not.toMatch(RAW);
    expect(root.textContent).not.toMatch(EASTERN);
    for (const labelled of root.querySelectorAll('[aria-label]')) {
      expect(labelled.getAttribute('aria-label')).not.toMatch(RAW);
      expect(labelled.getAttribute('aria-label')).not.toBe('');
    }
  }

  it.each([
    {
      ...arabic,
      dir: 'rtl',
      texts: [
        'الجدول الأسبوعي للجلسات',
        'الأسبوع من 05/04/2026 إلى 09/04/2026',
        'مسودة',
        'لم تُحدد مدة اليوم الدراسي',
        'بلا فصل',
        'بقيت جلسة واحدة',
        'مكتمل',
        'يوم إجازة: Founding day',
        'المهارات الحركية',
      ],
      label: 'علاج النطق، سالم، الثلاثاء، 7 أبريل، مسودة',
    },
    {
      ...english,
      dir: 'ltr',
      texts: [
        'Class Schedule',
        'Week from 05/04/2026 to 09/04/2026',
        'Draft',
        'daily totals are not checked',
        'Without a class',
        '1 left',
        'Complete',
        'Day off: Founding day',
        'Motor skills',
      ],
      label: 'Speech therapy, Salem, Tuesday 7 April, draft',
    },
  ])('has every text of the register ($language)', async ({ dir, texts, label, ...given }) => {
    const { el, session } = await openClassSchedule({
      ...(given as Language),
      url: `${PAGE}?grade=g1`,
      week: { ...week, schedule: { ...header, schoolDayMinutes: null } },
    });
    expect(document.documentElement.dir).toBe(dir);
    for (const text of texts) expect(words(el)).toContain(text);
    expect(session('x-salem')!.getAttribute('aria-label')).toBe(label);
    expectClean(el);
  });

  it.each([
    { ...arabic, texts: ['4 جلسات', 'ممتلئ', 'غائب'], day: ['300 من 300 دقيقة', 'عالية'] },
    { ...english, texts: ['4 sessions', 'Full', 'Absent'], day: ['300 of 300 minutes', 'High'] },
  ])('has every text by teacher ($language)', async ({ texts, day, ...given }) => {
    const p = await openClassSchedule({ ...(given as Language), url: `${PAGE}?by=teacher` });
    for (const text of texts) expect(words(p.el)).toContain(text);
    expectClean(p.el);
    await p.click(p.el.querySelector(`#day-${mona.id}-${TUESDAY}`));
    for (const text of day) expect(words(p.dialog())).toContain(text);
    expectClean(p.dialog()!);
  });

  it.each([
    { ...arabic, reasons: ['مضى', 'المعلم غائب'], problem: 'المعلم مسجّل غائبًا في هذا اليوم' },
    { ...english, reasons: ['Past', 'Teacher absent'], problem: 'marked absent on this day' },
  ])('has every text of a placed session ($language)', async ({ reasons, problem, ...given }) => {
    const p = await openClassSchedule({ ...(given as Language), url: `${PAGE}?grade=g1` });
    await p.click(p.session('x-problem'));
    const days = week.days.map(({ date }) => ({
      date,
      refusal:
        date < TUESDAY
          ? { code: 'iep.sessions.day_past', dayOffName: null }
          : date === TUESDAY
            ? { code: 'iep.sessions.teacher_absent', dayOffName: null }
            : null,
      fullRoomIds: ['r2'],
    }));
    await p.answer('GET', '/days', [
      { sessionServiceId: 'v', sessionId: 'x-problem', number: 2, days },
    ]);
    for (const text of [...reasons, problem]) expect(words(p.dialog())).toContain(text);
    expectClean(p.dialog()!);
    await p.click(document.querySelector('#place-room'));
    for (const option of document.querySelectorAll('mat-option')) expectClean(option);
  });

  it.each([
    {
      ...arabic,
      texts: ['في هذا الأسبوع 6 جلسات، وعدد المعلمين: 2.', 'بلا يوم في هذا الأسبوع: 3 جلسات'],
    },
    {
      ...english,
      texts: [
        '6 sessions with 2 teachers in this week.',
        'Still without a day this week: 3 sessions.',
      ],
    },
  ])('has every text of the approval ($language)', async ({ texts, ...given }) => {
    const p = await openClassSchedule(given as Language);
    const { open } = given.translations.iep.classSchedule.approve;
    await p.click(p.button(open));
    for (const text of texts) expect(words(p.dialog())).toContain(text);
    expectClean(p.dialog()!);
  });

  it.each([
    {
      ...arabic,
      by: 'اعتمده هدى، 05/04/2026 09:12',
      texts: [
        'نُقلت من الاثنين، 6 أبريل إلى الخميس، 9 أبريل.',
        'تغيّرت الغرفة من بلا غرفة إلى Red.',
        'تغيّرت الأولوية من عادية إلى عالية.',
        'ترتيب جديد ليوم منى، الثلاثاء، 7 أبريل.',
        'انضمت إلى مجموعة في الخميس، 9 أبريل.',
        'لم تعد في مجموعة، في الخميس، 9 أبريل.',
      ],
    },
    {
      ...english,
      by: 'Approved by Huda, 05/04/2026 09:12',
      texts: [
        'Moved from Monday 6 April to Thursday 9 April.',
        'Room changed from No Room to Red.',
        'Priority changed from Normal to High.',
        'Another order of the day of Mona, Tuesday 7 April.',
        'Joined a group on Thursday 9 April.',
        'Is in no group any more, on Thursday 9 April.',
      ],
    },
  ])('has every text of the log ($language)', async ({ by, texts, ...given }) => {
    const p = await openClassSchedule({ ...(given as Language), week: approved });
    expect(words(p.el)).toContain(by);
    await p.click(p.button(given.translations.iep.classSchedule.changes.open));
    const change: ScheduleChange = {
      id: 'c1',
      kind: 'Changed',
      by: huda,
      at: '2026-04-07T06:30:00Z',
      teacher: mona,
      orderedDay: null,
      sessionId: 'x',
      student: salem,
      service: { ar: 'علاج النطق', en: 'Speech therapy' },
      number: 1,
      before: { day: MONDAY, room: null, priority: 'Normal' },
      after: { day: THURSDAY, room: 'Red', priority: 'High' },
    };
    const order: ScheduleChange = {
      ...change,
      id: 'c2',
      kind: 'OrderChanged',
      orderedDay: TUESDAY,
      student: null,
      service: null,
      number: null,
      before: null,
      after: null,
    };
    const grouped: ScheduleChange = { ...change, id: 'c3', kind: 'Grouped' };
    const items = [change, order, grouped, { ...grouped, id: 'c4', kind: 'Ungrouped' }];
    await p.answer('GET', '/changes', { items, page: 1, pageSize: 20, totalCount: 4 });
    for (const text of texts) expect(words(p.dialog())).toContain(text);
    expectClean(p.dialog()!);
  });

  it.each([
    { ...arabic, title: 'أبريل 2026', texts: ['جلستان في المسودة', '3 جلسات'] },
    { ...english, title: 'April 2026', texts: ['2 sessions in the draft', '3 sessions'] },
  ])('has every text of the month ($language)', async ({ title, texts, ...given }) => {
    const p = await openClassSchedule({ ...(given as Language), url: `${PAGE}?view=month` });
    await p.answer('GET', '/months/2026-04', {
      today: TUESDAY,
      days: week.days.map(({ date, isSchoolDay, dayOffName }) => ({
        date,
        isSchoolDay,
        dayOffName,
        sessions: date === TUESDAY ? 3 : 0,
      })),
      weeks: [{ ...header, draftPlaces: 2 }],
    });
    expect(words(p.el.querySelector('h2'))).toBe(title);
    for (const text of texts) expect(words(p.el)).toContain(text);
    expectClean(p.el);
  });

  it.each([
    {
      ...arabic,
      label: 'علاج النطق، سالم، الثلاثاء، 7 أبريل، مسودة، مجموعة مع نورة',
      texts: ['المجموعة', 'يمكن أن تنضم', 'كل جلسة تنضم تأخذ غرفة هذه الجلسة', 'وستغادرها'],
    },
    {
      ...english,
      label: 'Speech therapy, Salem, Tuesday 7 April, draft, Group with Noura',
      texts: ['Group', 'Can join', 'gets the Room of this session', 'which it would leave'],
    },
  ])('has every text of a group ($language)', async ({ label, texts, ...given }) => {
    const items = week.items.map((i) => ({
      ...{ ...i, isGroupService: true },
      groupId: ['x-salem', 'x-noura'].includes(i.sessionId) ? 'g' : null,
    }));
    const p = await openClassSchedule({
      ...(given as Language),
      ...{ url: `${PAGE}?grade=g1`, week: { ...week, items } },
    });
    expect(p.session('x-salem')!.getAttribute('aria-label')).toBe(label);
    await p.click(p.session('x-salem'));
    await p.answer('GET', '/days', []);
    const shown = (student: object, groupId: string) => ({
      ...{ student, groupId, service: week.items[0].service, room: null },
      ...{ sessionId: groupId, number: 1, minutes: 45, version: 1 },
    });
    await p.answer('GET', '/places/x-salem/group', {
      ...{ groupId: 'g', members: [shown(noura, 'g')], canJoin: [shown(omar, 'other')] },
    });
    for (const text of texts) expect(words(p.dialog())).toContain(text);
    expectClean(p.dialog()!);
  });

  it('has a text for each refusal of the API, and for each state and priority', () => {
    const ofGroups = [
      'not_a_group_service',
      'another_teacher',
      'another_day',
      'same_student',
      'approve_first',
      'not_found',
    ];
    expect(Object.keys(arIep.errors.session_groups)).toEqual(ofGroups);
    expect(Object.keys(enIep.errors.session_groups)).toEqual(ofGroups);
    const codes = [
      'week_over',
      'already_approved',
      'has_problems',
      'nothing_left',
      'day_in_another_week',
      'order_outdated',
      'session_not_found',
      'student_not_found',
    ].sort();
    for (const { errors, classSchedule } of [arIep, enIep]) {
      expect(Object.keys(errors.class_schedule).sort()).toEqual(codes);
      expect(Object.keys(classSchedule.states)).toEqual(['None', 'Draft', 'Approved']);
      expect(Object.keys(classSchedule.priorities)).toEqual([...PRIORITIES]);
    }
  });

  it('has a name in the menu', () => {
    expect(arRoot.nav.classSchedule).toBe('الجدول الأسبوعي للجلسات');
    expect(enRoot.nav.classSchedule).toBe('Class Schedule');
  });
});
