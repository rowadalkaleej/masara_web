import { TestBed } from '@angular/core/testing';
import { AuthService } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { IepSessionRecord } from '@modules/iep/data-access/session-models';
import { iepRoutes } from '@modules/iep/iep.routes';
import { mona, sara } from '@modules/iep/testing/iep-data';
import { mine, pageOf, planned, recording, session } from '@modules/iep/testing/session-data';
import arDiagnosis from '../../public/i18n/diagnosis/ar.json';
import enDiagnosis from '../../public/i18n/diagnosis/en.json';
import arRoot from '../../public/i18n/ar.json';
import enRoot from '../../public/i18n/en.json';
import arIep from '../../public/i18n/iep/ar.json';
import enIep from '../../public/i18n/iep/en.json';

const arabic = {
  language: 'ar' as const,
  translations: { ...arRoot, diagnosis: arDiagnosis, iep: arIep },
};
const english = {
  language: 'en' as const,
  translations: { ...enRoot, diagnosis: enDiagnosis, iep: enIep },
};
type Language = typeof arabic | typeof english;

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(iep|common|errors|validation)\.\w|[{}]|undefined|null/;
const SESSION = '/api/v1/iep/sessions/x3';
const words = (el: Element) =>
  el
    .textContent!.replace(/[\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const value = (extra: object) => ({
  ...{ score: null, quantity: null, correct: null, attempts: null, helpGiven: null, note: null },
  ...extra,
});
const [asks, greets, names] = recording.board;
const recorded: IepSessionRecord = {
  ...recording,
  board: [
    { ...asks, result: value({ score: 7 }) },
    { ...greets, result: value({ quantity: 3, helpGiven: 'Verbal' }) },
    { ...names, result: value({ correct: 7, attempts: 10 }) },
  ] as IepSessionRecord['board'],
};

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('recording a session, with the real translations', () => {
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
        user: () => sara,
        permissions: () => new Set(),
        hasPermission: () => false,
        hasPermissionAny: () => false,
      },
    });
    const opened = await openCatalog(url, [{ path: 'iep', children: iepRoutes }], [], {
      language,
      translations,
    });
    const tick = async () => {
      for (let i = 0; i < 3; i++) await opened.tick();
    };
    await tick();
    const press = async (text: string, root: ParentNode = opened.el) => {
      [...root.querySelectorAll('button')].find((b) => words(b).startsWith(text))!.click();
      await tick();
    };
    return { ...opened, tick, press };
  }
  async function openSession(record: IepSessionRecord, given: Language) {
    const page = await open('/iep/sessions/x3', given);
    page.http.expectOne(SESSION).flush(record);
    await page.tick();
    expect(page.el.textContent).not.toMatch(RAW);
    return page;
  }

  it.each([
    {
      ...arabic,
      title: 'جارية منذ 10:30',
      texts: [
        'لم تظهر المهارة',
        'مساعدة كاملة',
        'مساعدة جزئية',
        'مستقل غالبًا',
        'متقن',
        '7 / 10',
        '3 مرات',
        '7 من 10 · 70%',
        'صحيحة',
        'خاطئة',
        'تم الحفظ',
      ],
      sheet: ['عُمل على 3 أهداف', 'لا يراها ولي الأمر أبدًا', 'توقّع باسم سارة', 'لا ينقصها شيء'],
    },
    {
      ...english,
      title: 'Running since 10:30',
      texts: [
        'Not shown',
        'Full help',
        'Partial help',
        'Mostly independent',
        'Mastered',
        '7 / 10',
        '3 times',
        '7 of 10 · 70%',
        'Correct',
        'Wrong',
        'Saved',
      ],
      sheet: [
        '3 objectives were worked on',
        'Guardians never see it',
        'You sign as Sara',
        'Nothing is missing',
      ],
    },
  ])(
    'has every text on the board and in the sheet ($language)',
    async ({ title, texts, sheet, ...given }) => {
      const page = await openSession(recorded, given as Language);
      const t = given.translations.iep.record;
      expect(document.documentElement.dir).toBe(given.language === 'ar' ? 'rtl' : 'ltr');
      expect(words(page.el.querySelector('h2')!)).toBe(title);
      for (const text of texts) expect(words(page.el)).toContain(text);
      for (const card of page.el.querySelectorAll('app-objective-card')) {
        for (const button of card.querySelectorAll<HTMLElement>('[aria-expanded=false]'))
          button.click();
      }
      await page.tick();
      expect(words(page.el)).toContain(t.help.Modelling);
      expect(words(page.el)).toContain(t.noteOptional);
      expect(page.el.textContent).not.toMatch(RAW);
      const answers = page.el.querySelectorAll('app-objective-card')[2];
      await page.press(t.typeNumbers, answers);
      expect(words(answers)).toContain(t.numbers.attempts);
      expect(page.el.textContent).not.toMatch(RAW);
      await page.press(t.finish.title);
      const dialog = document.querySelector('mat-dialog-container')!;
      for (const text of sheet) expect(words(dialog)).toContain(text);
      const minutes = dialog.querySelector<HTMLInputElement>('#actual-minutes')!;
      minutes.value = '';
      minutes.dispatchEvent(new Event('input'));
      await page.tick();
      expect(words(dialog)).toContain(t.gaps.ActualMinutes);
      await page.press(t.finish.sign, dialog);
      expect(words(dialog)).toContain(t.finish.signLater);
      expect(words(dialog)).toContain(t.finish.completeNow);
      expect(dialog.textContent).not.toMatch(RAW);
    },
  );

  it.each([
    {
      ...arabic,
      held: 'عُقدت بعد اليوم المخطط. الفرق: يومان.',
      completed: 'الجلسة مكتملة',
      hidden: 'يسجّل أحدهم هذه الجلسة.',
    },
    {
      ...english,
      held: 'Held 2 days after the planned date.',
      completed: 'The session is complete',
      hidden: 'Somebody is recording this session',
    },
  ])(
    'has every text of the other statuses ($language)',
    async ({ held, completed, hidden, ...given }) => {
      const t = given.translations.iep;
      const start = await openSession(planned, given as Language);
      expect(words(start.el)).toContain(t.record.toRecord);
      TestBed.resetTestingModule();
      const signed = { signedBy: sara, signedAt: '2026-04-08T08:00:00Z', runningSince: null };
      const complete = await openSession(
        {
          ...recorded,
          ...signed,
          ...{ status: 'Complete', canRecord: false, heldDate: '2026-04-08' },
          ...{ completedBy: mona, completedAt: '2026-04-08T09:00:00Z' },
          ...{ sessionNote: 'S', internalNote: 'I' },
        },
        given as Language,
      );
      for (const text of [completed, held, t.record.internalNoteHint])
        expect(words(complete.el)).toContain(text);
      TestBed.resetTestingModule();
      const incomplete = await openSession(
        { ...recorded, ...signed, status: 'Incomplete', actualMinutes: null },
        given as Language,
      );
      expect(words(incomplete.el)).toContain(t.record.gaps.ActualMinutes);
      TestBed.resetTestingModule();
      const draft = await openSession(
        { ...recording, isContentHidden: true, canRecord: false, board: [], heldDate: null },
        given as Language,
      );
      expect(words(draft.el)).toContain(hidden);
    },
  );

  it.each([
    { ...arabic, says: 'غيّر منى التسجيل' },
    { ...english, says: 'Mona changed the record' },
  ])(
    'has every text of a change that somebody else made ($language)',
    async ({ says, ...given }) => {
      const t = given.translations.iep.record;
      const page = await openSession(recording, given as Language);
      await page.press('7', page.el.querySelector('app-objective-card')!);
      await page.press(t.saveForLater);
      const sent = page.http.expectOne(`${SESSION}/record`);
      sent.flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });
      await page.tick();
      page.http.expectOne(SESSION).flush({ ...recorded, recordedBy: mona, version: 20 });
      await page.tick();
      const alert = page.el.querySelector('app-session-changed')!;
      for (const text of [says, t.conflict.here, t.conflict.there, t.conflict.takeMine])
        expect(words(alert)).toContain(text);
      expect(page.el.textContent).not.toMatch(RAW);
    },
  );

  it.each([
    {
      ...arabic,
      texts: [
        'تحتاج إجراءً منك',
        'مسودة',
        'جارية',
        'بقيت مفتوحة مدة طويلة',
        'ما زال ينقص: تاريخ الانعقاد',
      ],
    },
    {
      ...english,
      texts: [
        'Needs action',
        'Draft',
        'Running',
        'Left open too long',
        'Still missing: the held date',
      ],
    },
  ])('has every text of what needs action ($language)', async ({ texts, ...given }) => {
    const page = await open('/iep/sessions', given as Language);
    const { student } = mine;
    page.http
      .expectOne((r) => r.url.endsWith('/needing-action'))
      .flush(
        pageOf([
          {
            student,
            session: session(4, { status: 'Draft', heldDate: '2026-04-07' }),
            ...{ runningSince: '2026-04-07T07:30:00Z', isLeftOpenTooLong: false, missing: null },
          },
          {
            student,
            session: session(6, { status: 'Draft', heldDate: '2026-04-06' }),
            ...{ runningSince: '2026-04-06T07:30:00Z', isLeftOpenTooLong: true, missing: null },
          },
          {
            student,
            session: session(5, { status: 'Incomplete' }),
            ...{ runningSince: null, isLeftOpenTooLong: false, missing: ['HeldDate'] },
          },
        ]),
      );
    page.http
      .expectOne((r) => r.url.endsWith('/sessions/mine'))
      .flush(pageOf([{ ...mine, nextWithoutDay: [session(7, { canStart: true })] }]));
    await page.tick();
    for (const text of texts) expect(words(page.el)).toContain(text);
    expect(words(page.el)).toContain(given.translations.iep.mySessions.nextWithoutDay);
    expect(page.el.textContent).not.toMatch(RAW);
  });

  it.each([
    { ...arabic, question: 'فحص المتابعة: هل ما زالت المهارة ثابتة؟' },
    { ...english, question: 'Follow-up check: does the skill still hold?' },
  ])('asks the question of a follow-up check ($language)', async ({ question, ...given }) => {
    const [first, ...rest] = recording.board;
    const board = [{ ...first, status: 'Mastered' as const, isFollowUpCheck: true }, ...rest];
    const page = await openSession({ ...recording, board }, given as Language);
    const card = words(page.el.querySelector('app-objective-card')!);
    expect(card).toContain(question);
    expect(card).toContain(given.translations.iep.record.followUpCheck.notCounted);
  });

  it('has a text for each thing that can happen to the session meanwhile', () => {
    for (const { record, sessions } of [arIep, enIep]) {
      for (const status of Object.keys(sessions.statuses)) {
        expect(record.moved).toHaveProperty(status);
        expect(record.titles).toHaveProperty(status);
      }
    }
  });
});
