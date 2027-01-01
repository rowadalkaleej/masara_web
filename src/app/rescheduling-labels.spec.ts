import {
  ReschedulingItem,
  ReschedulingReasonCode,
} from '@modules/iep/data-access/rescheduling-models';
import { PAGE, openClassSchedule, words } from '@modules/iep/testing/open-class-schedule';
import { openForGuardian } from '@modules/iep/testing/open-my-iep';
import {
  SUNDAY,
  THURSDAY,
  TUESDAY,
  WEDNESDAY,
  mona,
  rami,
  salem,
  speech,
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

const REASONS: ReschedulingReasonCode[] = [
  'DayOff',
  'StaffAbsent',
  'AfterEnd',
  'StaffLeft',
  'DayFull',
];

const item: ReschedulingItem = {
  sessionId: 'x1',
  iepId: 'i1',
  student: salem,
  service: speech,
  day: WEDNESDAY,
  priority: 'High',
  minutes: 45,
  teacher: mona,
  reasons: REASONS.map((code) => ({
    code,
    dayOffNameAr: code === 'DayOff' ? 'العيد' : null,
    dayOffNameEn: code === 'DayOff' ? 'Eid' : null,
  })),
  waitingSince: TUESDAY,
  version: 7,
};

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('the sessions that need rescheduling, with the real translations', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-04-07T08:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  it.each([
    {
      ...arabic,
      texts: ['يوم إجازة: العيد', 'المعلم غائب', 'تنتظر منذ الثلاثاء، 7 أبريل', 'الأولوية: عالية'],
      step: [
        'شخص آخر في اليوم نفسه',
        'مقدم الخدمة',
        'يوم آخر',
        'من يعقدها في ذلك اليوم؟',
        'تسجيل أنها لم تُعقد',
        'الغرفة ممتلئة',
        'يومها الآن',
      ],
    },
    {
      ...english,
      texts: [
        'Day off: Eid',
        'The teacher is absent',
        'Waiting since Tuesday 7 April',
        'Priority: High',
      ],
      step: [
        'Somebody else on the same day',
        'Provider of the service',
        'Another day',
        'Who holds it on that day?',
        'Mark as Not held',
        'Room is full',
        'Its day now',
      ],
    },
  ])('has every text of the list and the step ($language)', async ({ texts, step, ...given }) => {
    const p = await openClassSchedule({ ...(given as Language), url: `${PAGE}?reschedule=true` });
    await p.answer('GET', '/to-reschedule', [item]);
    const card = p.el.querySelector('app-rescheduling-card')!;
    const listed = words(card);
    for (const text of texts) expect(listed).toContain(text);
    expect(card.textContent).not.toMatch(RAW);

    await p.answer('GET', '/to-reschedule', [item]);
    await p.answer('GET', '/to-reschedule/x1', {
      sessionId: 'x1',
      teachers: [{ person: rami, isProvider: true, refusal: null }],
      startDate: SUNDAY,
      endDate: THURSDAY,
      holders: [rami],
      holderId: rami.id,
      suggestedDay: null,
      days: [
        { date: WEDNESDAY, refusal: null, fullRoomIds: [] },
        {
          date: TUESDAY,
          refusal: { code: 'iep.sessions.room_full', dayOffNameAr: null, dayOffNameEn: null },
          fullRoomIds: [],
        },
      ],
    });
    for (const text of step) expect(words(p.dialog())).toContain(text);
    expect(p.dialog()!.textContent).not.toMatch(RAW);
  });

  it.each([
    {
      ...arabic,
      title: 'جلسات الأسبوع',
      moved: 'علاج النطق: نُقلت من الأحد، 5 أبريل',
      room: 'الغرفة: Blue',
    },
    {
      ...english,
      title: 'Sessions of the week',
      moved: 'Speech therapy: moved from Sunday 5 April',
      room: 'Room: Blue',
    },
  ])("has every text of the guardian's week ($language)", async (texts) => {
    const { title, moved, room, ...given } = texts;
    const p = await openForGuardian('/my-children/s1/week', given as Language);
    p.http
      .expectOne((r) => r.url === '/api/v1/iep/my-children/s1/week')
      .flush({
        startDate: SUNDAY,
        endDate: THURSDAY,
        today: TUESDAY,
        days: [
          {
            date: TUESDAY,
            sessions: [
              {
                service: { ar: speech.nameAr, en: speech.nameEn },
                teacher: mona,
                minutes: 45,
                room: 'Blue',
                movedFrom: SUNDAY,
              },
            ],
          },
        ],
      });
    await p.render();
    const text = words(p.el);
    // Any week can be shown, and its dates stand under the title.
    expect(words(p.el.querySelector('h1')!)).toBe(title);
    expect(words(p.el.querySelector('h2')!)).toMatch(/05\/04\/2026.*09\/04\/2026/);
    expect(text).toContain(moved);
    expect(text).toContain(room);
    expect(p.el.textContent).not.toMatch(RAW);
  });
});
