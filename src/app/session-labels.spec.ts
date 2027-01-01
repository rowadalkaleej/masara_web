import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { AuthService, BranchContextService } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { homeRoutes } from '@modules/home/home.routes';
import { Iep } from '@modules/iep/data-access/models';
import { iepRoutes } from '@modules/iep/iep.routes';
import { answerTeam } from '@modules/iep/testing/open-iep';
import { speech } from '@modules/iep/testing/iep-data';
import {
  mine,
  noDay,
  pageOf,
  session,
  week,
  withSessions,
} from '@modules/iep/testing/session-data';
import arDiagnosis from '../../public/i18n/diagnosis/ar.json';
import enDiagnosis from '../../public/i18n/diagnosis/en.json';
import arRoot from '../../public/i18n/ar.json';
import enRoot from '../../public/i18n/en.json';
import arHome from '../../public/i18n/home/ar.json';
import enHome from '../../public/i18n/home/en.json';
import arIep from '../../public/i18n/iep/ar.json';
import enIep from '../../public/i18n/iep/en.json';

const arabic = {
  language: 'ar' as const,
  dir: 'rtl',
  translations: { ...arRoot, diagnosis: arDiagnosis, home: arHome, iep: arIep },
};
const english = {
  language: 'en' as const,
  dir: 'ltr',
  translations: { ...enRoot, diagnosis: enDiagnosis, home: enHome, iep: enIep },
};
type Language = typeof arabic | typeof english;

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(iep|home|common|errors|validation)\.\w|[{}]|undefined|null/;
const IEP = '/api/v1/iep/ieps/i1';
const MINE = '/api/v1/iep/sessions/mine';

/** Without the marks that keep a value in its place in the sentence. */
const words = (el: Element) =>
  el
    .textContent!.replace(/[\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('the sessions, with the real translations', () => {
  /** Tuesday 7 April 2026. */
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-04-07T08:00:00Z') }));
  afterEach(() => {
    vi.useRealTimers();
    localStorage.removeItem('masara.lang');
    document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove());
  });

  async function open(url: string, { language, translations }: Language) {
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
        holdsRole: (keys: readonly string[]) => keys.includes('specialist'),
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
    return { ...opened, tick };
  }

  async function openCard(given: Language, extra: number) {
    const [service] = withSessions.services.sessionServices;
    const iep: Iep = {
      ...withSessions,
      services: {
        ...withSessions.services,
        sessionServices: [{ ...service, totalSessions: 26, extraSessions: extra }],
      },
    };
    const page = await open('/iep/ieps/i1', given);
    page.http.expectOne(IEP).flush(iep);
    await page.tick();
    await answerTeam({ http: page.http, render: page.tick });
    page.http.expectOne((r) => r.url === `${IEP}/sessions`).flush(week);
    await page.tick();
    const press = async (root: ParentNode, text: string) => {
      [...root.querySelectorAll('button')].find((b) => words(b).startsWith(text))!.click();
      await page.tick();
    };
    return { ...page, press, card: page.el.querySelector<HTMLElement>('app-sessions-card')! };
  }

  it.each([
    {
      ...arabic,
      texts: [
        'الأسبوع من 05/04/2026 إلى 09/04/2026',
        'الأحد، 5 أبريل',
        'لا جلسات',
        'علاج النطق',
        'الجلسة 1 من 24',
        'منى · 45 دقيقة',
        'يوم إجازة: يوم التأسيس',
        '23 من 24 بلا يوم',
      ],
      total: '26 · محسوب، منها جلستان إضافيتان',
    },
    {
      ...english,
      texts: [
        'Week from 05/04/2026 to 09/04/2026',
        'No sessions',
        'Speech therapy',
        'Session 1 of 24',
        'Mona · 45 minutes',
        'Day off: Founding day',
        '23 of 24 without a day',
      ],
      total: '26 · worked out, 2 of them extra',
    },
  ])(
    'have every text of the week and of the total ($language)',
    async ({ texts, total, ...given }) => {
      const { el, card } = await openCard(given as Language, 2);
      expect(document.documentElement.dir).toBe(given.dir);
      for (const text of texts) expect(words(card)).toContain(text);
      const off = given.language === 'ar' ? 'يوم التأسيس' : 'Founding day';
      expect(words(card.querySelector('.off')!)).toContain(off);
      expect(card.textContent).not.toMatch(RAW);
      expect(words(el.querySelector('app-session-service-item')!)).toContain(total);
      const now = [...card.querySelectorAll('.turn button')].find((b) =>
        words(b).includes(given.translations.iep.sessions.week.now),
      )!;
      expect(document.getElementById(now.getAttribute('aria-describedby')!)!.textContent).toBe(
        given.translations.iep.sessions.week.isNow,
      );
    },
  );

  it.each([
    {
      ...arabic,
      refused: [
        'لا دراسة في الفرع في هذا اليوم من الأسبوع',
        'هذا يوم إجازة في الفرع: يوم التأسيس.',
        'اختر 02/07/2026 أو يومًا قبله',
        'الغرفة Blue ممتلئة في هذا اليوم',
        'عدّل شخص آخر هذه الجلسة',
      ],
    },
    {
      ...english,
      refused: [
        'no school on this day of the week',
        'The branch has a day off then: Founding day.',
        'Choose 02/07/2026 or an earlier day',
        'The Room Blue is full on this day',
        'Someone else changed this session meanwhile',
      ],
    },
  ])(
    'have every text of setting a day and of its refusals ($language)',
    async ({ refused, ...given }) => {
      const { card, http, press, tick } = await openCard(given as Language, 0);
      const t = given.translations.iep;
      await press(card, given.language === 'ar' ? '23 من 24' : '23 of 24');
      http
        .expectOne((r) => r.url.endsWith('/sessions/undated'))
        .flush(pageOf([session(2, { isMine: true }), session(3)], 23));
      await tick();
      expect(words(card)).toContain(t.sessions.mine);
      expect(words(card)).toContain(t.sessions.more);
      const item = card.querySelector('.undated app-session-item')!;
      await press(item, t.sessions.setDay);
      const input = item.querySelector<HTMLInputElement>('input')!;
      const answers = [
        [{ code: 'iep.sessions.no_school_day' }, 400],
        [
          {
            code: 'iep.sessions.day_off',
            dayOffNameAr: 'يوم التأسيس',
            dayOffNameEn: 'Founding day',
          },
          400,
        ],
        [{ code: 'iep.sessions.day_after_end', lastDay: '2026-07-02' }, 400],
        [{ code: 'iep.sessions.room_full', roomId: 'r1', roomName: 'Blue' }, 400],
        [{ code: 'common.concurrency_conflict' }, 409],
      ] as const;
      for (const [i, [body, status]] of answers.entries()) {
        input.value = `2026-04-1${i}`;
        input.dispatchEvent(new Event('input'));
        await press(item, given.translations.common.save);
        http
          .expectOne('/api/v1/iep/sessions/x2/planned-date')
          .flush(body, { status, statusText: 'Refused' });
        await tick();
        expect(words(item)).toContain(refused[i]);
        expect(item.textContent).not.toMatch(RAW);
      }
      // The list is not closed with the typed day in it before somebody says so.
      await press(card, given.language === 'ar' ? '23 من 24' : '23 of 24');
      const dialog = document.querySelector('mat-dialog-container')!;
      for (const text of Object.values(t.sessions.unsaved)) expect(words(dialog)).toContain(text);
    },
  );

  it('have a text for each refusal of the API', () => {
    const codes = [
      'not_found',
      'active_only',
      'not_planned',
      'at_limit',
      'removes_days',
      'total_below_recorded',
      'day_past',
      'day_after_end',
      'no_school_day',
      'day_off',
      'not_yours',
      'already_started',
      'day_to_come',
      'student_busy',
      'teacher_busy',
      'room_busy',
      'not_draft',
      'has_record',
      'not_started',
      'already_signed',
      'not_signed',
      'complete',
      'missing',
      'held_in_future',
      'held_before_start',
      'not_marked_not_held',
      'substitute_is_provider',
      'substitute_not_on_care_team',
      'teacher_absent',
      'teacher_full',
      'student_full',
      'room_full',
      'room_not_offered',
    ].sort();
    const ofChanges = [
      'not_found',
      'complete_only',
      'waiting',
      'not_waiting',
      'nothing_changed',
    ].sort();
    const ofResults = [
      'not_yours',
      'pending',
      'mastered',
      'before_check',
      'stopped',
      'no_responsible',
      'wrong_measure',
      'help_on_rating',
    ].sort();
    for (const { errors } of [arIep, enIep]) {
      expect(Object.keys(errors.sessions).sort()).toEqual(codes);
      expect(Object.keys(errors.session_results).sort()).toEqual(ofResults);
      expect(Object.keys(errors.session_changes).sort()).toEqual(ofChanges);
      expect(errors.completion).toHaveProperty('unfinished_sessions');
    }
  });

  it.each([
    {
      ...arabic,
      question: '3 جلسات، في 06/04/2026 و08/04/2026 (جلستان). وتبقى كل الجلسات الأخرى بأيامها.',
    },
    {
      ...english,
      question:
        '3 sessions, on 06/04/2026 and 08/04/2026 (2 sessions). All other sessions stay, with their days.',
    },
  ])(
    'have a question that names how many sessions go, their days and what stays ($language)',
    async ({ question, ...given }) => {
      const { el, http, press, tick } = await openCard(given as Language, 0);
      const t = given.translations.iep;
      const item = el.querySelector('app-session-service-item')!;
      await press(item, t.services.actions.total.open);
      const input = item.querySelector<HTMLInputElement>('input')!;
      input.value = '3';
      input.dispatchEvent(new Event('input'));
      await press(item, t.services.actions.total.send);
      const days = ['2026-04-06', '2026-04-08', '2026-04-08'];
      http
        .expectOne(`${IEP}/session-services/${speech.id}/total`)
        .flush(
          { code: 'iep.sessions.removes_days', count: 3, days },
          { status: 409, statusText: 'Conflict' },
        );
      await tick();
      const dialog = document.querySelector('mat-dialog-container')!;
      expect(words(dialog)).toContain(t.sessions.removal.title);
      expect(words(dialog)).toContain(question);
      expect(words(dialog)).toContain(t.sessions.removal.keep);
      expect(dialog.textContent).not.toMatch(RAW);
    },
  );

  it.each([
    {
      ...arabic,
      texts: ['24 جلسة لك', '20 بلا يوم', 'الخميس 09/04/2026', 'أيام سابقة', 'تجدها في الخطة: 2'],
    },
    {
      ...english,
      texts: [
        '24 sessions are yours',
        '20 without a day',
        'Thursday 09/04/2026',
        'Earlier days',
        'on the IEP: 2',
      ],
    },
  ])('have every text of "My sessions" ($language)', async ({ texts, ...given }) => {
    const page = await open('/iep/sessions', given as Language);
    page.http.expectOne((r) => r.url === MINE).flush(pageOf([mine], 2));
    await page.tick();
    for (const text of texts) expect(words(page.el)).toContain(text);
    expect(words(page.el)).toContain(given.translations.iep.mySessions.more);
    expect(page.el.textContent).not.toMatch(RAW);
  });

  describe('on the home page', () => {
    async function line(students: number, given: Language) {
      const page = await open('/home', given);
      // The Today list comes with code of its own.
      (await page.requestTo('/api/v1/iep/sessions/mine/today')).flush(noDay);
      for (const request of page.http.match(() => true)) {
        const { url } = request.request;
        if (url === MINE) request.flush({ items: [], totalCount: students });
        else if (/\/(care-team\/my-students|needing-action)$/.test(url))
          request.flush({ items: [], totalCount: 0 });
        else if (url.endsWith('/attention-list/mine'))
          request.flush({ waitsForDecision: [], worthALook: [] });
        else request.flush(url.endsWith('/home') ? null : []);
      }
      await page.tick();
      return page.el.querySelector('app-home-line');
    }

    it.each([
      { ...arabic, n: 1, says: 'لك جلسات مع طالب واحد' },
      { ...arabic, n: 2, says: 'لك جلسات مع طالبين' },
      { ...arabic, n: 3, says: 'لك جلسات مع 3 طلاب' },
      { ...arabic, n: 11, says: 'لك جلسات مع 11 طالبًا' },
      { ...english, n: 1, says: 'You have sessions with 1 student' },
      { ...english, n: 3, says: 'You have sessions with 3 students' },
    ])('count $n students and open the page ($language)', async ({ n, says, ...given }) => {
      const el = (await line(n, given as Language))!;
      expect(words(el)).toBe(says);
      expect(el.querySelector('a')!.getAttribute('href')).toBe('/iep/sessions');
    });

    it('have no line when there are none', async () => {
      expect(await line(0, english)).toBeNull();
    });
  });
});
