import { TestBed } from '@angular/core/testing';
import { AuthService } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { GuardianSession } from '@modules/iep/data-access/guardian-models';
import { IepSessionRecord } from '@modules/iep/data-access/session-models';
import { iepRoutes } from '@modules/iep/iep.routes';
import { mona, sara } from '@modules/iep/testing/iep-data';
import { childIeps, openMyIep } from '@modules/iep/testing/open-my-iep';
import {
  changeable,
  complete,
  iepOfSession,
  mood,
  planned,
  proposed,
  recording,
  removal,
  sessionFile,
  slept,
} from '@modules/iep/testing/session-data';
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
const RAW = /(iep|common|errors|validation|diagnosis)\.\w|[{}]|undefined|null/;
const SESSION = '/api/v1/iep/sessions/x3';
const words = (el: Element) =>
  el
    .textContent!.replace(/[\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('what happens around a recorded session, with the real translations', () => {
  /** Tuesday 7 April 2026. */
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-04-07T08:00:00Z') }));
  afterEach(() => {
    vi.useRealTimers();
    localStorage.removeItem('masara.lang');
    document.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove());
  });

  async function openSession(session: IepSessionRecord, { language, translations }: Language) {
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
    const opened = await openCatalog(
      '/iep/sessions/x3',
      [{ path: 'iep', children: iepRoutes }],
      [],
      { language, translations },
    );
    const tick = async () => {
      for (let i = 0; i < 3; i++) await opened.tick();
    };
    await tick();
    opened.http.expectOne(SESSION).flush(session);
    await tick();
    for (const asked of opened.http.match('/api/v1/iep/ieps/i1')) asked.flush(iepOfSession);
    await tick();
    expect(opened.el.textContent).not.toMatch(RAW);
    const press = async (text: string, root: ParentNode = opened.el) => {
      [...root.querySelectorAll<HTMLElement>('button, label')]
        .find((b) => words(b) === text)!
        .click();
      await tick();
      expect(document.body.textContent).not.toMatch(RAW);
    };
    return { ...opened, tick, press };
  }

  it.each([
    {
      ...arabic,
      texts: ['تحتاج إلى تسجيل', 'يعقد منى هذه الجلسة بدلًا من سارة.'],
      reasons: ['غاب الطالب', 'غاب من كان سيعقد الجلسة', 'كانت المدرسة مغلقة', 'سبب آخر'],
    },
    {
      ...english,
      texts: ['Needs recording', 'Mona holds this session in place of Sara.'],
      reasons: [
        'The student was absent',
        'The staff member was absent',
        'The school was closed',
        'Another reason',
      ],
    },
  ])('has every text before the start ($language)', async ({ texts, reasons, ...given }) => {
    const t = given.translations.iep.record;
    const page = await openSession(
      {
        ...planned,
        ...{ needsRecording: true, canMarkNotHeld: true, substitute: mona, isMine: false },
        ...{ canSetSubstitute: true, canSetGuardianView: true },
      },
      given as Language,
    );
    for (const text of [...texts, t.guardian.off]) expect(words(page.el)).toContain(text);
    await page.press(t.notHeld.open);
    for (const text of reasons) expect(words(page.el)).toContain(text);
    await page.press(reasons[3]);
    expect(words(page.el)).toContain(t.notHeld.text);
    await page.press(t.notHeld.send);
    await page.press(t.substitute.change);
  });

  it.each([
    { ...arabic, by: 'سارة، 07/04/2026 11:00' },
    { ...english, by: 'Sara, 07/04/2026 11:00' },
  ])('has every text of one that was not held ($language)', async ({ by, ...given }) => {
    const t = given.translations.iep;
    const page = await openSession(
      {
        ...{ ...planned, status: 'NotHeld', canStart: false, canSetBack: true, board: [] },
        notHeld: { reason: 'Other', text: 'A trip', by: sara, at: '2026-04-07T08:00:00Z' },
      },
      given as Language,
    );
    for (const text of [by, 'A trip', t.sessions.notHeld.Other, t.record.notHeld.setBack])
      expect(words(page.el)).toContain(text);
  });

  it.each([
    { ...arabic, who: 'اقترحه سارة، 07/04/2026 11:00', count: 'عدد التغييرات: 1' },
    { ...english, who: 'Proposed by Sara, 07/04/2026 11:00', count: 'Changed: 1' },
  ])(
    'has every text of a change and of a decision ($language)',
    async ({ who, count, ...given }) => {
      const t = given.translations.iep.record;
      const page = await openSession(
        { ...changeable, canPropose: true, isEnteredLate: true },
        given as Language,
      );
      expect(words(page.el)).toContain(t.enteredLate);
      await page.press(t.change.propose.open);
      await page.press('8', page.el.querySelector('app-objective-card')!);
      expect(words(page.el)).toContain(count);
      await page.press(t.change.next);
      const sheet = document.querySelector('mat-dialog-container')!;
      for (const text of [t.change.before, t.change.after, t.change.oldCounts, t.change.reason])
        expect(words(sheet)).toContain(text);
      TestBed.resetTestingModule();
      const deciding = await openSession(
        {
          ...{ ...complete, isMine: false, canDecide: true, hasWaitingChange: true },
          changes: [
            proposed,
            {
              ...{ ...proposed, id: 'c0', status: 'Rejected', rejectReason: 'No' },
              ...{ decidedBy: mona, decidedAt: '2026-04-07T09:00:00Z' },
            },
            { ...proposed, id: 'c9', status: 'Applied' },
          ],
        },
        given as Language,
      );
      for (const text of [who, t.changes.decide, t.changes.outcomes.Applied, t.changes.wasChanged])
        expect(words(deciding.el)).toContain(text);
      await deciding.press(t.changes.reject);
      expect(words(deciding.el)).toContain(t.changes.sendRejection);
    },
  );

  it.each([
    { ...arabic, limit: 'والفيديو 50' },
    { ...english, limit: 'videos 50 MB' },
  ])(
    'has every text of the questions and the files of a session ($language)',
    async ({ limit, ...given }) => {
      const t = given.translations.iep.record;
      const asked = {
        questions: [slept, mood],
        requiredFiles: [
          { id: 'r1', kind: 'Audio' as const, isMissing: true, canRemove: true },
          { id: null, kind: 'Photo' as const, isMissing: false, canRemove: false },
        ],
        ...{ canAddFile: true, canRequireFile: true, canSetGuardianView: true },
      };
      const file = { canRemove: true, canShow: true, isAddedAfterSigning: true };
      const page = await openSession(
        { ...recording, ...asked, files: [sessionFile('f1', file)] },
        given as Language,
      );
      for (const text of [
        ...[limit, t.questions.topHint, t.files.needed, t.files.missing, t.files.there],
        ...[t.files.stopRequiring, t.files.requireHint, t.files.afterSigning, t.files.guardianHint],
      ])
        expect(words(page.el)).toContain(text);
      page.el.querySelector<HTMLElement>('.finish')!.click();
      await page.tick();
      const sheet = document.querySelector('mat-dialog-container')!;
      for (const text of [t.questions.DuringOrAfterSession, t.gaps.Answer, t.gaps.File])
        expect(words(sheet)).toContain(text);
      expect(words(sheet)).not.toMatch(RAW);

      TestBed.resetTestingModule();
      const deciding = await openSession(
        {
          ...{ ...complete, canSetGuardianView: true, areFilesOfGroup: true },
          files: [sessionFile('f1', { isShownToGuardian: true })],
          fileRemovals: [
            { ...removal, canDecide: true },
            {
              ...{ ...removal, id: 'm0', status: 'Rejected', rejectReason: 'No' },
              ...{ decidedBy: mona, decidedAt: '2026-04-07T09:00:00Z' },
            },
            { ...removal, id: 'm9', fileId: 'f9', status: 'Applied' },
          ],
        },
        given as Language,
      );
      for (const text of [
        ...[t.files.decide, t.files.accept, t.files.shown, t.files.ofGroup],
        ...[t.files.outcomes.Rejected, t.files.outcomes.Applied],
      ])
        expect(words(deciding.el)).toContain(text);
      await deciding.press(t.files.keep);
    },
  );

  it('has a text for each mark, reason and state of the two languages', () => {
    for (const { sessions, record, myIep } of [arIep, enIep]) {
      for (const reason of ['StudentAbsent', 'StaffAbsent', 'SchoolClosed', 'Other']) {
        expect(sessions.notHeld).toHaveProperty(reason);
        expect(myIep.sessions.notHeld).toHaveProperty(reason);
      }
      expect(Object.keys(myIep.sessions.help)).toEqual(Object.keys(record.help));
      expect(record.moved).toHaveProperty('setBack');
    }
  });

  it.each([
    {
      ...arabic,
      texts: [
        'مع منى، 45 دقيقة.',
        '7 من 10',
        'الإجابات الصحيحة: 7 من 10 (70%).',
        'غاب من كان سيعقدها',
        'ملفات من هذه الجلسة:',
      ],
    },
    {
      ...english,
      texts: [
        'With Mona, 45 minutes.',
        '7 out of 10',
        'Correct answers: 7 of 10 (70%).',
        'It was not held: the staff member was absent.',
        'Files from this session:',
      ],
    },
  ])('tells the guardian of a session in plain words ($language)', async ({ texts, ...given }) => {
    const service = { ar: 'علاج النطق', en: 'Speech therapy' };
    const result = {
      ...{ objective: { ar: 'يطلب', en: 'Asks' }, unit: null, quantity: null, helpGiven: null },
      ...{ score: null, correct: null, attempts: null },
    };
    const sessions: GuardianSession[] = [
      {
        ...{ service, status: 'Complete', heldDate: '2026-04-06', actualMinutes: 45 },
        ...{ heldBy: { fullName: 'منى', fullNameEn: 'Mona' }, sessionNote: 'Went well' },
        files: [
          {
            ...{ id: 'f1', kind: 'Video', fileName: 'swing.mov' },
            ...{ contentType: 'video/quicktime', sizeBytes: 2048 },
          },
        ],
        results: [
          { ...result, measurementType: 'Rating', score: 7 },
          { ...result, measurementType: 'PercentCorrect', correct: 7, attempts: 10 },
        ],
      },
      { service, status: 'NotHeld', plannedDate: null, notHeldReason: 'StaffAbsent' },
    ];
    const page = await openMyIep('', given as Language);
    await page.answer(childIeps);
    await page.answerSessions(sessions);
    const card = page.el.querySelector('.sessions')!;
    for (const text of texts) expect(words(card)).toContain(text);
    expect(words(card)).not.toMatch(RAW);
    // Nothing that only the staff knows.
    expect(words(card)).not.toMatch(/supervisor|مشرف|internal|داخلية/i);
  });
});
