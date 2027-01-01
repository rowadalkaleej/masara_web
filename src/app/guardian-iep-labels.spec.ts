import { TestBed } from '@angular/core/testing';
import { AuthService, MY_CHILD_CARDS } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { IEP_MY_CHILD_CARDS } from '@modules/iep';
import { GuardianIep } from '@modules/iep/data-access/guardian-models';
import { Iep } from '@modules/iep/data-access/models';
import { IepPrint } from '@modules/iep/data-access/print-models';
import { iepRoutes } from '@modules/iep/iep.routes';
import {
  activated,
  completed,
  draft,
  inProgress,
  longerTime,
  noSections,
  readOnly,
  sara,
  social,
  speech,
  teamMeeting,
  worked,
} from '@modules/iep/testing/iep-data';
import {
  childIep,
  childIeps,
  firstTerm,
  fullChildIep,
  openMyIep,
  secondTerm,
} from '@modules/iep/testing/open-my-iep';
import { appConfig } from './app.config';
import arDiagnosis from '../../public/i18n/diagnosis/ar.json';
import enDiagnosis from '../../public/i18n/diagnosis/en.json';
import arRoot from '../../public/i18n/ar.json';
import enRoot from '../../public/i18n/en.json';
import arIep from '../../public/i18n/iep/ar.json';
import enIep from '../../public/i18n/iep/en.json';

const arabic = {
  language: 'ar' as const,
  dir: 'rtl',
  translations: { ...arRoot, diagnosis: arDiagnosis, iep: arIep },
};
const english = {
  language: 'en' as const,
  dir: 'ltr',
  translations: { ...enRoot, diagnosis: enDiagnosis, iep: enIep },
};
type Language = typeof arabic | typeof english;

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(iep|app|diagnosis|definitions|common|validation|status)\.\w|[{}]|undefined|null/;
/** Without the marks that keep a value in its place in a sentence. */
const words = (el: Element) =>
  el
    .textContent!.replace(/[\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const IEP = '/api/v1/iep/ieps/i1';

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe("the guardian's page of an IEP, with the real translations", () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  async function open(ieps: GuardianIep[], given: Language, terms = [secondTerm]) {
    const page = await openMyIep('', given);
    await page.answer({ ...childIeps, terms, ieps });
    return page;
  }

  it.each([
    {
      ...arabic,
      texts: [
        'تمتد هذه الخطة من 12/03/2026 إلى 25/06/2026.',
        'مستوى طفلك الآن',
        'ما يجيده طفلك',
        'ما يحتاج إليه طفلك',
        'ما يهم أسرتك أكثر من غيره',
        'ما يقوله طفلك',
        'يعمل عليه طفلك الآن',
        'كانت البداية 4 من 10 في 02/03/2026. والمطلوب 8 من 10.',
        'والمطلوب 8% من الإجابات صحيحة.',
        'كانت البداية 4 دقائق. والمطلوب 8 دقائق أو أكثر.',
        'والمطلوب 8 مرات أو أقل.',
        'مدة الجلسة 45 دقيقة، ضمن مجموعة.',
        'من 12/03/2026 إلى 01/05/2026.',
        'في: رياضيات وعلوم',
        'إلى أين وصل طفلك',
        'في المتوسط، هذا 41.7% من الطريق إلى المطلوب. ما تعلّمه طفلك حتى الآن: 1 من 4.',
        'هذا 58.3% من الطريق بين البداية والمطلوب. أحدث نتيجة: 7 من 10، في 09/04/2026.',
        'أحدث نتيجة: 66.7% من الإجابات صحيحة، في 10/04/2026.',
      ],
      staffWords: /قاعدة|خط الأساس|المعيار|الظرف|معيار|مشرف|مخفي|مستوى الأداء/,
    },
    {
      ...english,
      texts: [
        'This IEP runs from 12/03/2026 to 25/06/2026.',
        'Where your child is now',
        'What your child does well',
        'What your child needs',
        'What matters most to your family',
        'What your child says',
        'Your child is working on it',
        'It began at 4 out of 10 on 02/03/2026. The aim is 8 out of 10.',
        'The aim is 8% correct.',
        'It began at 4 minutes. The aim is 8 minutes or more.',
        'The aim is 8 times or less.',
        '2 sessions a week, 45 minutes a session, in a group.',
        'From 12/03/2026 to 01/05/2026.',
        'in Math and Science',
        'How far your child has come',
        'On average, this is 41.7% of the way to the aims. Learned so far: 1 of 4.',
        'This is 58.3% of the way from the start to the aim. The latest result: 7 out of 10, on 09/04/2026.',
        'The latest result: 66.7% correct, on 10/04/2026.',
      ],
      staffWords: /rule|minimum|baseline|criterion|mastery|supervisor|hidden|present level/i,
    },
  ])('has every part in plain words ($language)', async (given) => {
    const page = await open([fullChildIep], given);
    expect(document.documentElement.dir).toBe(given.dir);
    for (const text of given.texts) expect(words(page.el)).toContain(text);
    expect(words(page.el)).not.toMatch(RAW);
    expect(words(page.el)).not.toMatch(given.staffWords);
  });

  it.each([
    { ...arabic, texts: ['اكتملت هذه الخطة.', 'أُلغيت هذه الخطة في 20/05/2026'] },
    { ...english, texts: ['This IEP is completed.', 'This IEP was cancelled on 20/05/2026'] },
  ])('has every text of those that ended, in an earlier term too ($language)', async (given) => {
    const ended = (id: string, status: 'Completed' | 'Cancelled') => ({
      ...fullChildIep,
      id,
      status,
      endedOn: '2026-05-20',
    });
    const page = await openMyIep('?term=t1', given);
    await page.answer(
      {
        ...childIeps,
        terms: [secondTerm, firstTerm],
        termId: 't1',
        ieps: [ended('i1', 'Completed'), ended('i2', 'Cancelled')],
      },
      't1',
    );
    for (const text of given.texts) expect(words(page.el)).toContain(text);
    expect(words(page.el)).not.toMatch(RAW);
  });

  it.each(
    [arabic, english].flatMap((given) =>
      (['SpecialClass', 'ResourceRoom', 'PartialInclusion', 'FullInclusion'] as const).map(
        (kind) => ({ ...given, kind }),
      ),
    ),
  )('has a sentence for the placement $kind ($language)', async ({ kind, ...given }) => {
    const placement = { kind, periodsPerWeek: null, sharedActivities: null };
    const page = await open([{ ...childIep, placement }], given);
    expect(words(page.el.querySelector('.placement p')!)).toBe(
      given.translations.iep.myIep.placement[kind],
    );
  });

  it.each([
    { ...arabic, hints: /مخفي|أُخفي|مسودة|لم يُعرض/ },
    { ...english, hints: /hidden|draft|not shown|confirm/i },
  ])('is calm without an IEP, and hints at nothing ($language)', async (given) => {
    for (const terms of [[secondTerm], [secondTerm, firstTerm]]) {
      const page = await open([], given, terms);
      expect(words(page.el)).not.toMatch(RAW);
      expect(words(page.el)).not.toMatch(given.hints);
      TestBed.resetTestingModule();
    }
  });

  it("has its card on the child's page", () => {
    const cards = (appConfig.providers.flat() as { provide?: unknown; useValue?: unknown }[])
      .filter((p) => p.provide === MY_CHILD_CARDS)
      .flatMap((p) => p.useValue);
    expect(cards).toContain(IEP_MY_CHILD_CARDS[0]);
  });
});

describe('the printed IEP, with the real translations', () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  async function open(url: string, { language, translations }: Language) {
    TestBed.overrideProvider(AuthService, {
      useValue: {
        accessToken: () => null,
        isAuthenticated: () => false,
        user: () => null,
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
    return { ...opened, tick };
  }
  const press = (root: ParentNode, label: string) =>
    [...root.querySelectorAll<HTMLElement>('button')]
      .find((b) => b.textContent!.includes(label))!
      .click();

  const section = { ...noSections.familyRole.section, isShown: true, hasEntry: true };
  const full: Iep = {
    ...readOnly({
      ...inProgress(worked),
      services: {
        ...activated.services,
        sessionServices: [{ ...speech, hasEnded: true }],
        supportServices: [{ ...social, outsideCentre: 'Hope' }],
      },
      accommodations: { ...activated.accommodations, items: [longerTime] },
      placement: { kind: 'PartialInclusion', periodsPerWeek: 6, sharedActivities: 'Art' },
      teamMeeting,
      requiredSpecializations: [
        { specialization: speech.service, isCovered: true },
        { specialization: social.service, isCovered: false },
      ],
    }),
    sections: {
      behaviourPlan: {
        section,
        entries: [
          {
            id: 'b1',
            behaviour: 'Leaves his seat',
            likelyReason: 'Avoidance',
            strategies: [],
            responsible: sara,
            replacementBehaviour: 'Asks for a break',
            whatToDo: 'Stay calm',
            objective: null,
          },
        ],
      },
      transitionPlan: {
        section,
        type: 'Work',
        expectedDate: '2026-09-01',
        actions: [
          {
            id: 'x1',
            description: 'Visit',
            responsible: sara,
            dueDate: '2026-04-01',
            isDone: true,
            doneAt: '2026-04-01T08:00:00Z',
            doneBy: sara,
          },
        ],
      },
      familyRole: {
        section,
        practices: [],
        contactHow: 'By phone',
        contactHowOften: 'Weekly',
        guidance: 'Praise him',
      },
      consultation: {
        section,
        canAddEntry: false,
        entries: [
          {
            id: 'c1',
            heldOn: '2026-04-01',
            participants: 'Mona',
            topic: 'Seating',
            outcome: 'In front',
            notes: 'None',
            addedBy: sara,
            addedAt: '2026-04-01T08:00:00Z',
            correctedBy: null,
            correctedAt: null,
            canEdit: false,
          },
        ],
      },
    },
  };
  const row = (id: string) => ({
    id,
    name: { ar: 'يقرأ', en: 'Reads' },
    firstWeek: 1,
    lastWeek: 3,
  });
  const print: IepPrint = {
    printedOn: '2026-04-02',
    printedBy: sara,
    iep: full,
    calendar: {
      isCut: true,
      objectives: [row('o1')],
      sessionServices: [{ ...row('v1'), sessions: [2, 0, 0] }],
      supportServices: [row('w1')],
      weeks: [
        { number: 1, schoolDays: 5, daysOff: [], isInIep: true },
        {
          number: 2,
          schoolDays: 0,
          daysOff: [{ nameAr: 'إجازة الربيع', nameEn: 'Spring break' }],
          isInIep: true,
        },
        { number: 3, schoolDays: 5, daysOff: [], isInIep: false },
      ].map((w) => ({ ...w, startDate: '2026-03-08', endDate: '2026-03-12' })),
    },
  };

  it.each(
    [arabic, english].flatMap((given) =>
      [
        print,
        { ...print, iep: readOnly(draft), calendar: null },
        { ...print, iep: { ...readOnly(completed), sections: full.sections } },
      ].map((answer) => ({ ...given, status: answer.iep.status, answer })),
    ),
  )('has every text ($language, $status)', async ({ answer, status, ...given }) => {
    const page = await open('/iep/ieps/i1/print', given);
    const t = given.translations.iep;
    expect(words(page.el)).toContain(t.print.isLogged);
    press(page.el, t.print.prepare);
    page.http.expectOne(`${IEP}/print`).flush(answer);
    await page.tick();
    expect(words(page.el)).toContain(given.translations.app.school);
    expect(words(page.el).includes(t.print.isDraft)).toBe(status === 'Draft');
    expect(words(page.el).includes(given.language === 'ar' ? 'إجازة الربيع' : 'Spring break')).toBe(
      !!answer.calendar,
    );
    expect(words(page.el)).not.toMatch(RAW);
    expect(page.el.textContent).not.toContain(t.notes.medications.title);
    // A copy can reach the family, so it does not even name the consultation.
    const paper = page.el.querySelector('app-printed-iep')!;
    expect(paper.textContent).not.toContain(t.sections.names.Consultation);
    expect(paper.textContent).not.toContain('Seating');
  });

  it.each([arabic, english])('has every text of its log ($language)', async (given) => {
    const page = await open('/iep/ieps/i1', given);
    const { log } = given.translations.iep.print;
    page.http.expectOne(IEP).flush(completed);
    await page.tick();
    press(page.el, log.show);
    page.http.expectOne(`${IEP}/printings`).flush([]);
    await page.tick();
    const dialog = document.querySelector('app-file-openings-dialog')!;
    expect(words(dialog)).toContain(log.title);
    expect(words(dialog)).toContain(log.none);
  });

  it.each(
    [arabic, english].flatMap((given) =>
      [true, false].map((isCancelledShown) => ({ ...given, isCancelledShown })),
    ),
  )(
    'a Cancelled IEP says what the guardian sees ($language, shown: $isCancelledShown)',
    async ({ isCancelledShown, ...given }) => {
      const page = await open('/iep/ieps/i1', given);
      const t = given.translations.iep.guardianView.cancelled;
      page.http.expectOne(IEP).flush({
        ...completed,
        status: 'Cancelled',
        ended: { ...completed.ended!, how: 'Cancelled', reason: 'By mistake' },
        guardianView: { ...completed.guardianView!, isCancelledShown },
      });
      await page.tick();
      const card = page.el.querySelector('app-guardian-view-card')!;
      expect(words(card)).toContain(isCancelledShown ? t.shown : t.hidden);
      expect(words(card)).toContain(isCancelledShown ? t.hideHint : t.showHint);
      expect(words(card)).not.toMatch(RAW);
      if (isCancelledShown) return;
      press(card, t.show);
      await page.tick();
      const dialog = document.querySelector('app-confirm-dialog')!;
      expect(words(dialog)).toContain(given.translations.iep.guardianParts.Services);
      expect(words(dialog)).not.toMatch(RAW);
    },
  );
});
