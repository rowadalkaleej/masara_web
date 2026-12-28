import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { AuthService, BranchContextService } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { homeRoutes } from '@modules/home/home.routes';
import { MyToday } from '@modules/iep/data-access/today-models';
import { iepRoutes } from '@modules/iep/iep.routes';
import {
  dayWith,
  groupOf,
  noDay,
  ofToday,
  planned,
  recording,
} from '@modules/iep/testing/session-data';
import arRoot from '../../public/i18n/ar.json';
import enRoot from '../../public/i18n/en.json';
import arHome from '../../public/i18n/home/ar.json';
import enHome from '../../public/i18n/home/en.json';
import arIep from '../../public/i18n/iep/ar.json';
import enIep from '../../public/i18n/iep/en.json';

const arabic = {
  language: 'ar' as const,
  translations: { ...arRoot, home: arHome, iep: arIep },
};
const english = {
  language: 'en' as const,
  translations: { ...enRoot, home: enHome, iep: enIep },
};
type Language = typeof arabic | typeof english;

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(iep|home|common|errors|validation)\.\w|[{}]|undefined|null/;
const TODAY = '/api/v1/iep/sessions/mine/today';
/** Whoever holds sessions has a role of the care team too. */
const SUPERVISOR = ['branch_special_education_supervisor', 'teacher'];
const words = (el: Element) =>
  el
    .textContent!.replace(/[\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const running = {
  ...{ student: recording.student, session: recording, missing: null },
  ...{ runningSince: '2026-04-07T07:30:00Z', isLeftOpenTooLong: false },
};
const busy = (number: number, code: string) =>
  ofToday(number, 'Omar', { canStart: false }, { blockedBy: [`iep.sessions.${code}`] });

/** Tuesday 7 April 2026. */
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-04-07T08:00:00Z') }));
afterEach(() => {
  vi.useRealTimers();
  localStorage.removeItem('masara.lang');
  document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove());
});

async function open(
  url: string,
  { language, translations }: Language,
  roles: string[] = ['specialist'],
) {
  TestBed.overrideProvider(AuthService, {
    useValue: {
      accessToken: () => null,
      isAuthenticated: () => false,
      user: () => ({ fullName: 'منى', fullNameEn: 'Mona' }),
      portal: () => 'staff',
      permissions: () => new Set(),
      hasPermission: () => false,
      hasPermissionAny: () => false,
    },
  });
  TestBed.overrideProvider(MatIconRegistry, { useValue: new FakeMatIconRegistry() });
  TestBed.overrideProvider(BranchContextService, {
    useValue: {
      branches: () => [],
      activeBranchId: () => null,
      activeBranch: () => null,
      holdsRole: (keys: readonly string[]) => keys.some((key) => roles.includes(key)),
    },
  });
  const opened = await openCatalog(
    url,
    [
      { path: 'home', children: homeRoutes },
      { path: 'iep', children: iepRoutes },
    ],
    [],
    { language, translations },
  );
  const tick = async () => {
    for (let i = 0; i < 3; i++) await opened.tick();
  };
  await tick();
  const press = async (text: string, root: ParentNode = opened.el) => {
    [...root.querySelectorAll('button')].find((b) => words(b).includes(text))!.click();
    await tick();
  };
  return { ...opened, tick, press };
}

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('the day and the week of who holds sessions, with the real translations', () => {
  it.each([
    {
      ...arabic,
      left: 'بقيت 5 جلسات',
      texts: [
        'بقيت مفتوحة مدة طويلة',
        'أيام سابقة',
        'مشغولة الآن',
        'الطالب في جلسة أخرى جارية الآن',
        'الغرفة Blue مستخدمة في جلسة أخرى جارية الآن',
        'انتهت اليوم: 1',
      ],
      details: ['الخدمة', 'الغرفة', '45 دقيقة', 'البدء الآن', 'عُقدت من قبل', 'لم تُعقد'],
      refusal: 'من يعقد هذه الجلسة في جلسة أخرى جارية الآن',
    },
    {
      ...english,
      left: '5 sessions left',
      texts: [
        'Left open too long',
        'Earlier days',
        'Busy now',
        'The student is in another running session now',
        'The Room Blue is in use in another running session now',
        'Done today: 1',
      ],
      details: ['Service', 'Room', '45 minutes', 'Start now', 'Already held', 'Not held'],
      refusal: 'Who holds this session is in another running session now',
    },
  ])(
    'have every text of the list and of the details ($language)',
    async ({ left, texts, details, refusal, ...given }) => {
      const page = await open('/iep/today', given as Language);
      const day = dayWith(
        [
          ofToday(1, 'Reem'),
          ofToday(2, 'Huda', { plannedDate: '2026-04-01', needsRecording: true }),
          busy(3, 'student_busy'),
          busy(4, 'room_busy'),
          ofToday(5, 'Sami'),
        ],
        {
          leftOpen: [{ ...running, isLeftOpenTooLong: true }],
          done: [ofToday(6, 'Lina', { status: 'Complete' })],
        },
      );
      page.http.expectOne(TODAY).flush(day);
      await page.tick();
      expect(words(page.el.querySelector('h2')!)).toBe(left);
      for (const text of texts) expect(words(page.el)).toContain(text);
      expect(page.el.textContent).not.toMatch(RAW);

      page.el.querySelector<HTMLElement>('#today-x1')!.click();
      await page.tick();
      const sheet = document.querySelector('mat-dialog-container')!;
      for (const text of details) expect(words(sheet)).toContain(text);
      await page.press(given.translations.iep.record.start, sheet);
      page.http
        .expectOne((r) => r.url.endsWith('/x1/start'))
        .flush(
          { code: 'iep.sessions.teacher_busy', runningSessionId: 'x9' },
          { status: 409, statusText: 'Conflict' },
        );
      await page.tick();
      expect(words(sheet)).toContain(refusal);
      expect(words(sheet)).toContain(given.translations.iep.record.openRunning);
      expect(sheet.textContent).not.toMatch(RAW);
    },
  );

  it.each([
    {
      ...arabic,
      names: 'ريم وريم',
      texts: ['مجموعة', 'الطالب في جلسة أخرى جارية الآن'],
      notYours: 'يمكن لمشرف أن يبدأها',
    },
    {
      ...english,
      names: 'Omar and Huda',
      texts: ['Group', 'The student is in another running session now'],
      notYours: 'A Supervisor can start it',
    },
  ])('have every text of a group ($language)', async ({ names, texts, notYours, ...given }) => {
    const page = await open('/iep/today', given as Language);
    const group = [busy(1, 'student_busy'), ofToday(2, 'Huda')];
    page.http.expectOne(TODAY).flush(dayWith([groupOf('g1', group)]));
    await page.tick();
    for (const text of [names, ...texts]) expect(words(page.el)).toContain(text);
    page.el.querySelector<HTMLElement>('#today-g1')!.click();
    await page.tick();
    const lost = { canStart: false, blockedBy: ['iep.sessions.not_yours'] };
    page.http.expectOne(TODAY).flush(dayWith([groupOf('g1', group, lost)]));
    await page.tick();
    const sheet = document.querySelector('mat-dialog-container')!;
    expect(words(sheet)).toContain(notYours);
    expect(sheet.textContent).not.toMatch(RAW);
  });

  it.each([
    { ...arabic, texts: ['جلسة جماعية', 'تم الحفظ', 'جارية منذ 10:30', 'إلى صفحة هذه الجلسة'] },
    {
      ...english,
      texts: ['Group session', 'Saved', 'Running since', 'To the page of this session'],
    },
  ])('have every text of the board of a group ($language)', async ({ texts, ...given }) => {
    const page = await open('/iep/groups/g1', given as Language);
    const group = { id: 'g1', room: null, sessions: [running] };
    page.http.expectOne('/api/v1/iep/sessions/groups/g1').flush(group);
    await page.tick();
    page.http.expectOne('/api/v1/iep/sessions/x3').flush(recording);
    await page.tick();
    for (const text of texts) expect(words(page.el)).toContain(text);
    expect(page.el.textContent).not.toMatch(RAW);
    const tabs = page.el.querySelector('[role=tablist]')!;
    expect(tabs.getAttribute('aria-label')).toBe(given.translations.iep.group.students);
  });

  it.each([
    { ...arabic, texts: ['أسبوعي', 'الثلاثاء، 7 أبريل · اليوم', 'مكتملة', 'Blue'] },
    { ...english, texts: ['My week', 'Tuesday 7 April · Today', 'Complete', 'Blue'] },
  ])('have every text of the week ($language)', async ({ texts, ...given }) => {
    const page = await open('/iep/my-week', given as Language);
    const { student, session, room } = ofToday(1, 'Reem', { status: 'Complete' });
    page.http.expectOne('/api/v1/iep/sessions/mine/week').flush({
      ...{ today: '2026-04-07', startDate: '2026-04-07', endDate: '2026-04-08' },
      days: ['2026-04-07', '2026-04-08'].map((date, i) => ({
        ...{ date, isSchoolDay: true, dayOffName: null },
        sessions: i ? [] : [{ student, session, room, position: 1, groupId: null }],
      })),
    });
    await page.tick();
    for (const text of texts) expect(words(page.el)).toContain(text);
    expect(page.el.textContent).not.toMatch(RAW);
  });

  it.each([
    { ...arabic, warning: 'لم تعد هذه الجلسة تُعد جارية', since: 'مفتوحة منذ 10:30' },
    { ...english, warning: 'no longer counts as running', since: 'Open since 10:30' },
  ])(
    'warn on the board of what is left open too long ($language)',
    async ({ warning, since, ...given }) => {
      const page = await open('/iep/sessions/x3', given as Language);
      page.http
        .expectOne('/api/v1/iep/sessions/x3')
        .flush({ ...recording, isLeftOpenTooLong: true });
      await page.tick();
      expect(words(page.el)).toContain(warning);
      expect(words(page.el.querySelector('h2')!)).toBe(since);
    },
  );
});

describe('the home page of who holds sessions', () => {
  const answerRest = (page: Awaited<ReturnType<typeof open>>) => {
    for (const request of page.http.match((r) => r.url !== TODAY)) {
      const { url } = request.request;
      if (/\/(sessions\/mine|care-team\/my-students|needing-action)$/.test(url))
        request.flush({ items: [], totalCount: 0 });
      else request.flush(url.endsWith('/home') ? null : []);
    }
  };
  async function openHome(day: MyToday | null, given: Language, roles?: string[]) {
    const page = await open('/home', given, roles);
    const today = await page.requestTo(TODAY);
    if (day) today.flush(day);
    else today.flush(null, { status: 503, statusText: 'Unavailable' });
    answerRest(page);
    await page.tick();
    return page;
  }
  const isBefore = (a: Element, b: Element) =>
    !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

  it.each([arabic, english])('has their Today list on top ($language)', async (given) => {
    const { el } = await openHome(dayWith([ofToday(1, 'Reem')]), given);
    const list = el.querySelector('app-today .card')!;
    expect(words(list)).toContain(given.language === 'ar' ? 'بقيت جلسة واحدة' : '1 session left');
    expect(isBefore(list, el.querySelector('app-home-queue')!)).toBe(true);
    expect(el.querySelector('app-home-line')).toBeNull();
    expect(el.textContent).not.toMatch(RAW);
  });

  it('gives way to the session that runs, and is there again after it', async () => {
    const page = await openHome(dayWith([], { running: [running] }), english);
    expect(words(page.el)).toMatch(/Speech therapy ?Running since 10:30 ?Record$/);
    expect(page.el.querySelectorAll('h1')).toHaveLength(1);
    document.dispatchEvent(new Event('visibilitychange'));
    page.http.expectOne(TODAY).flush(dayWith([]));
    await page.tick();
    answerRest(page);
    await page.tick();
    expect(words(page.el)).toContain('Welcome, Mona');
    expect(page.el.querySelector('app-home-queue')).not.toBeNull();
  });

  it('reads its tasks again after a session was marked as not held', async () => {
    const page = await openHome(dayWith([ofToday(1, 'Reem')]), english);
    await page.press('Reem');
    const sheet = document.querySelector('mat-dialog-container')!;
    await page.press('Not held', sheet);
    sheet.querySelector<HTMLElement>('mat-radio-button input')!.click();
    await page.press('Mark as not held', sheet);
    page.http
      .expectOne((r) => r.url.endsWith('/x1/not-held'))
      .flush({ ...planned, status: 'NotHeld' });
    await page.tick();
    page.http.expectOne((r) => r.url.endsWith('/sessions/mine/needing-action'));
  });

  it('stands when the list cannot be read, which can be tried again', async () => {
    const page = await openHome(null, english);
    expect(page.el.querySelector('app-home-queue')).not.toBeNull();
    await page.press('Try again');
    page.http.expectOne(TODAY).flush(noDay);
    await page.tick();
    // Who holds no sessions sees nothing of it.
    expect(page.el.querySelector('app-today')!.children).toHaveLength(0);
  });

  it.each([
    { ...arabic, n: 1, says: 'بقيت لك جلسة واحدة' },
    { ...arabic, n: 2, says: 'بقيت لك جلستان' },
    { ...arabic, n: 3, says: 'بقيت لك 3 جلسات' },
    { ...arabic, n: 11, says: 'بقيت لك 11 جلسة' },
    { ...english, n: 1, says: 'You have 1 session left' },
    { ...english, n: 3, says: 'You have 3 sessions left' },
  ])('has one line for a Supervisor with $n ($language)', async ({ n, says, ...given }) => {
    const sessions = Array.from({ length: n }, (_, i) => ofToday(i + 1, 'Reem'));
    const { el } = await openHome(dayWith(sessions), given as Language, SUPERVISOR);
    const line = el.querySelector('app-home-line')!;
    expect(words(line)).toBe(says);
    expect(line.querySelector('a')!.getAttribute('href')).toBe('/iep/today');
    expect(el.querySelector('app-today .card')).toBeNull();
  });

  it('is filled by the session that a Supervisor runs too', async () => {
    const { el } = await openHome(dayWith([], { running: [running] }), english, SUPERVISOR);
    expect(words(el)).toMatch(/Speech therapy ?Running since 10:30 ?Record$/);
  });

  it.each([
    ['a Branch Manager', 'branch_manager'],
    ['a Supervisor who can hold none', 'branch_special_education_supervisor'],
  ])('asks nothing of it for %s', async (_, role) => {
    const page = await open('/home', english, [role]);
    answerRest(page);
    await page.tick();
    expect(page.el.querySelector('app-today-outlet')).toBeNull();
    page.http.expectNone(TODAY);
  });
});
