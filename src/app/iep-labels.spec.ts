import { TestBed } from '@angular/core/testing';
import { AuthService, STUDENT_LINKS } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { DIAGNOSIS_STUDENT_LINKS } from '@modules/diagnosis';
import { IEP_STUDENT_LINKS } from '@modules/iep';
import {
  HistoryChange,
  HistoryItem,
  HistoryKind,
  Iep,
  IepObjective,
} from '@modules/iep/data-access/models';
import { IepActivation } from '@modules/iep/data-access/activation-models';
import { ACCOMMODATION_TYPES } from '@modules/iep/data-access/accommodation-models';
import {
  ENDS_BEFORE,
  LEFT_OUT,
  NEEDS_SOMEBODY,
  ObjectiveToCarry,
} from '@modules/iep/data-access/next-models';
import { LIKELY_REASONS } from '@modules/iep/data-access/section-models';
import { iepRoutes } from '@modules/iep/iep.routes';
import {
  activated,
  addedSection,
  chartOfWorked,
  completed,
  draft,
  entry,
  inPrimary,
  inProgress,
  longerTime,
  mastered,
  mona,
  noSections,
  objective,
  offeredAccommodation,
  offeredForm,
  offeredService,
  options,
  primaryOptions,
  ready,
  review,
  sara,
  social,
  speech,
  speechForm,
  started,
  suggested,
  suggestedAccommodation,
  summary,
  teamMeeting,
  timetable,
  worked,
  written,
} from '@modules/iep/testing/iep-data';
import { drawnAt } from '@modules/iep/testing/drawing-width';
import { answerTeam } from '@modules/iep/testing/open-iep';
import { appConfig } from './app.config';
import arDiagnosis from '../../public/i18n/diagnosis/ar.json';
import enDiagnosis from '../../public/i18n/diagnosis/en.json';
import arHome from '../../public/i18n/home/ar.json';
import enHome from '../../public/i18n/home/en.json';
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
const RAW = /(iep|diagnosis|definitions|common|validation|status)\.\w|[{}]|undefined|null/;

const API = '/api/v1/iep';
const IEP = `${API}/ieps/i1`;
const team = {
  canAddAnyone: true,
  canAddMatching: true,
  canRemove: true,
  members: [],
  requiredSpecializations: [],
};
/** Without the marks that keep a value in its place in the sentence. */
const words = (el: Element) =>
  el
    .textContent!.replace(/[\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const value = (text: string) => ({ value: text, ar: null, en: null });
const change = (field: string, before: string | null, after: string | null): HistoryChange => ({
  field,
  before: before === null ? null : value(before),
  after: after === null ? null : value(after),
  of: null,
});
const both = { value: null, ar: 'يقرأ', en: 'Reads' };
/** Every field that the API names in the history. */
const CHANGES: HistoryChange[] = [
  {
    field: 'ageRange',
    before: null,
    after: { value: null, ar: 'الابتدائية', en: 'Primary' },
    of: null,
  },
  {
    field: 'template',
    before: { value: null, ar: 'القياسي', en: 'Standard' },
    after: { value: null, ar: 'الابتدائية', en: 'Primary' },
    of: null,
  },
  change('length', 'EndOfAcademicYear', 'Months'),
  change('lengthMonths', null, '6'),
  change('noticeDays', '14', '30'),
  change('graceDays', '7', '2'),
  change('behaviourPlan', 'Hidden', 'Shown'),
  change('transitionPlan', 'Shown', 'Required'),
  change('familyRole', 'Hidden', 'Required'),
  change('consultation', 'Hidden', 'Shown'),
  change('sessionsWithoutImprovement', '4', null),
  change('daysWithoutSession', null, '21'),
  change('followUpCheckDays', '28', '42'),
  change('masteryRule.sessions', '3', '2'),
  change('masteryRule.consecutive', 'true', 'false'),
  change('guardianSees', '', 'Progress,Services'),
  change('familyPriorities', null, 'Water'),
  change('studentViews', 'Play', null),
  {
    field: 'strengths',
    before: { value: null, ar: 'ب', en: 'B' },
    after: null,
    of: { value: null, ar: 'التواصل', en: 'Communication' },
  },
  {
    field: 'needs',
    before: null,
    after: { value: null, ar: 'ب', en: 'B' },
    of: { value: null, ar: 'التواصل', en: 'Communication' },
  },
  ...['objective', 'performance', 'condition', 'criterion', 'unit', 'strategy', 'responsible'].map(
    (field) => ({ field, before: null, after: both, of: both }),
  ),
  { field: 'points', before: null, after: { value: null, ar: 'أ\nب', en: 'A\nB' }, of: both },
  change('reason', null, 'Too hard'),
  change('measurementType', 'Rating', 'PercentCorrect'),
  change('direction', 'HigherIsBetter', 'LowerIsBetter'),
  change('target', '10', '80'),
  change('trials', null, '10'),
  change('minimumAttempts', null, '5'),
  change('priority', '1', '2'),
  change('baseline', '4', '5.5'),
  change('baselineOn', null, '2026-03-04'),
  change('status', 'NotStarted', 'Stopped'),
  change('status', 'InProgress', 'Stopped'),
  change('status', 'RuleMet', 'Stopped'),
  change('status', 'RuleMet', 'Mastered'),
  change('followUpCheckOn', null, '2026-05-08'),
  change('reviewFlag', null, 'NoImprovement'),
  change('reviewFlag', null, 'NoSession'),
  change('ownText', 'Waiting', 'Approved'),
  ...['service', 'provider'].map((field) => ({ field, before: both, after: both, of: both })),
  change('sessionsPerWeek', '2', '3'),
  change('sessionMinutes', '30', '45'),
  change('mode', 'Individual', 'Group'),
  { ...change('startDate', null, '2026-03-05'), of: both },
  change('endDate', '2026-06-01', null),
  change('totalByHand', '20', null),
  { ...change('extraSessions', '1', null), of: both },
  { ...change('sessions', '24', '26'), of: both },
  { ...change('sessionsMoved', null, '12'), of: both },
  {
    ...change('plannedDate', null, '2026-04-09'),
    of: { value: null, ar: 'علاج النطق (منى), 3', en: 'Speech therapy (Mona), 3' },
  },
  change('plannedDate', '2026-04-09', null),
  change('goal', null, 'Plays'),
  change('activities', 'Weekly', 'Daily'),
  change('outsideCentre', null, 'Hope'),
  change('staffNote', null, 'Inhaler'),
  ...['accommodation', 'sessionForm'].map((field) => ({
    field,
    before: null,
    after: both,
    of: null,
  })),
  { field: 'subjects', before: null, after: { value: null, ar: 'أ\nب', en: 'A\nB' }, of: both },
  { field: 'sessionForms', before: null, after: { value: null, ar: 'أ\nب', en: 'A\nB' }, of: null },
  change('note', null, 'Near the board'),
  change('placement', 'SpecialClass', 'PartialInclusion'),
  change('periodsPerWeek', null, '6'),
  change('sharedActivities', null, 'Art'),
  change('classTimetable', 'a.pdf', 'b.pdf'),
  change('section', null, 'FamilyRole'),
  change('behaviour', 'Shouts', 'Leaves his seat'),
  // What somebody wrote is the name of the entry.
  { ...change('likelyReason', 'Attention', 'Sensory'), of: value('Shouts') },
  {
    field: 'strategies',
    before: null,
    after: { value: null, ar: 'أ\nب', en: 'A\nB' },
    of: value('Shouts'),
  },
  { ...change('done', 'false', 'true'), of: value('Visit') },
  { ...change('dueDate', '2026-03-10', '2026-03-12'), of: value('Visit') },
  { field: 'linkedObjective', before: both, after: null, of: value('Shouts') },
  { field: 'instruction', before: null, after: both, of: both },
  change('transitionType', 'NextStage', 'Work'),
  change('expectedDate', null, '2026-09-01'),
  change('heldOn', '2026-03-10', '2026-03-12'),
  change('status', 'Draft', 'Active'),
  change('guardianView', null, 'Services,Progress'),
  change('cancelledShown', 'false', 'true'),
  change('signedCopy', 'a.pdf', 'b.pdf'),
  { ...change('reviewedOn', '2026-04-20', '2026-04-19'), of: value('2026-04-20') },
  { ...change('recommendations', null, 'Words'), of: value('2026-04-20') },
  ...(['Continue', 'Change', 'Stop'] as const).map((decision) => ({
    ...change('decision', null, decision),
    of: { value: null, ar: 'التواصل (2026-04-20)', en: 'Communication (2026-04-20)' },
  })),
  {
    ...change('view', null, 'Words'),
    of: { value: null, ar: 'منى (2026-04-20)', en: 'Mona (2026-04-20)' },
  },
  { ...change('reviewFile', 'a.pdf', 'b.pdf'), of: value('2026-04-20') },
  change('status', 'Active', 'Completed'),
  change('how', null, 'ByItself'),
  change('how', null, 'ByHand'),
  change('how', null, 'NextActivated'),
  change('endedOn', '2026-06-01', null),
  change('cancelReason', 'By mistake', null),
  change('preparedFrom', null, '2025-09-01'),
  ...['SessionService', 'SupportService', 'Accommodation', 'SessionForm'].map((part) => ({
    field: `leftOut${part}`,
    before: both,
    after: null,
    of: null,
  })),
  { ...change('reasonCode', null, 'IepEnded'), of: both },
  ...[
    'replacementBehaviour',
    'whatToDo',
    'action',
    'contactHow',
    'contactHowOften',
    'guidance',
    'topic',
    'participants',
    'attendees',
    'outcome',
    'notes',
  ].map((field) => change(field, null, 'Words')),
];
const KINDS: HistoryKind[] = [
  'Created',
  'AgeRangeChosen',
  'TemplateSwitched',
  'SetUp',
  'SettingsChanged',
  'PresentLevelChanged',
  'FamilyPrioritiesChanged',
  'StudentViewsChanged',
  'PresentLevelAdded',
  'ObjectiveAdded',
  'ObjectiveChanged',
  'ResponsibleChanged',
  'BaselineCorrected',
  'ObjectiveStopped',
  'ObjectiveMastered',
  'ObjectiveReopened',
  'ReviewFlagAnswered',
  'ReviewFlagDismissed',
  'ObjectiveRemoved',
  'PendingObjectiveWritten',
  'PendingObjectiveChanged',
  'PendingObjectiveApproved',
  'PendingObjectiveRejected',
  'SessionServiceAdded',
  'SessionServiceChanged',
  'SessionServiceEnded',
  'SessionServiceRemoved',
  'ServiceProviderChanged',
  'SupportServiceAdded',
  'SupportServiceChanged',
  'SupportServiceEnded',
  'SupportServiceRemoved',
  'StaffMedicalNoteChanged',
  'MedicationsChanged',
  'AccommodationAdded',
  'AccommodationChanged',
  'AccommodationRemoved',
  'PlacementChosen',
  'SessionFormAdded',
  'SessionFormRemoved',
  'ClassTimetableAttached',
  'SectionAdded',
  'SectionRemoved',
  'BehaviourAdded',
  'BehaviourChanged',
  'BehaviourRemoved',
  'TransitionPlanChanged',
  'TransitionPlanRemoved',
  'TransitionActionAdded',
  'TransitionActionChanged',
  'TransitionActionRemoved',
  'FamilyRoleChanged',
  'FamilyPracticeAdded',
  'FamilyPracticeChanged',
  'FamilyPracticeRemoved',
  'ConsultationAdded',
  'ConsultationChanged',
  'ConsultationRemoved',
  'Activated',
  'GuardianViewChanged',
  'TeamMeetingRecorded',
  'MeetingCopyAttached',
  'ReviewRecorded',
  'ReviewCorrected',
  'ReviewRemoved',
  'ReviewViewWritten',
  'ReviewFileAttached',
  'EndDateChanged',
  'Completed',
  'Cancelled',
  'ObjectivesCarriedOver',
  'Reopened',
  'ExtraSessionAdded',
  'PlannedDateChanged',
  'SessionStarted',
  'SessionStartUndone',
  'SessionRecorded',
  'SessionSigned',
  'SessionCompleted',
];
const history = KINDS.map((kind, i): HistoryItem => ({
  id: kind,
  kind,
  by: kind === 'Completed' ? null : sara,
  at: '2026-03-12T08:00:00Z',
  changes: i === 4 ? CHANGES : [],
}));

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('the IEP screens, with the real translations', () => {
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

  async function openPlan(iep: Iep, given: Language) {
    const page = await open('/iep/ieps/i1', given);
    page.http.expectOne(IEP).flush(iep);
    await page.tick();
    await answerTeam({ http: page.http, render: page.tick }, team);
    page.http
      .expectOne((r) => r.url === `${IEP}/history`)
      .flush({ items: history, page: 1, pageSize: 10, totalCount: 99 });
    await page.tick();
    return page;
  }

  it.each([
    {
      ...arabic,
      age: 'العمر: 4 سنوات وشهران',
      question: 'قالب هذه الفئة هو «قالب الابتدائية»، والمختار الآن «قالب الطفولة المبكرة».',
      answers: ['نعم، استخدام «قالب الابتدائية»', 'لا، إبقاء «قالب الطفولة المبكرة»'],
      held: 'أجب عن سؤال القالب أولًا لبدء الخطة.',
    },
    {
      ...english,
      age: 'Age: 4 years and 2 months',
      question:
        'The template of this age range is "Primary template". The one chosen now is "Early years template".',
      answers: ['Yes, use "Primary template"', 'No, keep "Early years template"'],
      held: 'Answer the question about the template first to start the IEP.',
    },
  ])('have every text on the first screen and its question ($language)', async (given) => {
    const page = await open('/iep/ieps/i1', given);
    page.http.expectOne(IEP).flush(inPrimary);
    await page.tick();
    page.http.expectOne(`${IEP}/set-up`).flush(primaryOptions);
    await page.tick();
    expect(document.documentElement.dir).toBe(given.dir);
    expect(words(page.el.querySelector('.age')!)).toContain(given.age);
    const question = page.el.querySelector('.question')!;
    expect(words(question)).toContain(given.question);
    expect([...question.querySelectorAll('button')].map(words)).toEqual(given.answers);
    expect(words(page.el.querySelector('.start')!)).toContain(given.held);
    page.el.querySelector<HTMLElement>('.age button')!.click();
    await page.tick();
    expect(page.el.querySelectorAll('.ranges button')).toHaveLength(2);
    expect(page.el.textContent).not.toMatch(RAW);
  });

  it.each([
    { ...arabic, rule: '3 جلسات (متتالية)', ages: 'كل الأعمار' },
    { ...english, rule: '3 sessions in a row', ages: 'All ages' },
  ])('have every text on the page of a template ($language)', async (given) => {
    const page = await open('/iep/ieps/i1?template=t0', given);
    page.http.expectOne(IEP).flush(draft);
    await page.tick();
    page.http.expectOne(`${IEP}/set-up`).flush(options);
    await page.tick();
    const template = page.el.querySelector('app-template-page')!;
    expect(words(template)).toContain(given.rule);
    expect(words(template.querySelector('.ages')!)).toBe(given.ages);
    expect(template.textContent).not.toMatch(RAW);
  });

  it.each([
    {
      ...arabic,
      texts: ['موعد التفعيل المستهدف', 'مستوى الأداء الحالي', 'الخدمات الأكاديمية', 'خط الأساس'],
      changes: [
        'من «—» إلى «6 أشهر»',
        'من «4 جلسات» إلى «متوقف»',
        'من «3 جلسات» إلى «جلستان»',
        'من «لا شيء» إلى «التقدم والخدمات»',
        'النقاط · يقرأ: أ وب',
        'من «تقدير من 0 إلى 10» إلى «نسبة الإجابات الصحيحة»',
        'من «—» إلى «04/03/2026»',
        'تاريخ البداية · يقرأ: من «كما في الخطة» إلى «05/03/2026»',
        'من «30 دقيقة» إلى «45 دقيقة»',
        'من «20» إلى «محسوب»',
        'اليوم المخطط · علاج النطق (منى) · الجلسة 3: من «بلا يوم» إلى «09/04/2026»',
        'الجلسات التي انتقلت إلى مقدم الخدمة الجديد · يقرأ: 12',
        'المواد · يقرأ: أ وب',
        'من «صف خاص» إلى «دمج جزئي»',
        'السبب المرجح · Shouts: من «لفت الانتباه» إلى «حسي»',
        'الإنجاز · Visit: من «لم يتم» إلى «تم»',
        'القسم: دور الأسرة',
        'السبب · يقرأ: انتهت الخطة',
        'اكتمال الخطة النظام ·',
        'القرار · التواصل (20/04/2026): إيقاف',
        'كيف انتهت: لأن الخطة التالية فُعّلت',
        'أُعدت من الخطة التي بدأت يوم: 01/09/2025',
        'خدمة بجلسات لم تُرحَّل: يقرأ',
        'لم يُختر أي هدف.',
      ],
    },
    {
      ...english,
      texts: ['Activate by', 'Present level', 'Academic services', 'Baseline'],
      changes: [
        'from "—" to "6 months"',
        'from "4 sessions" to "Off"',
        'from "3 sessions" to "2 sessions"',
        'from "Nothing" to "Progress and Services"',
        'Points · Reads: A and B',
        'from "Rating 0 to 10" to "Percent correct"',
        'from "—" to "04/03/2026"',
        'Start date · Reads: from "that of the IEP" to "05/03/2026"',
        'from "30 minutes" to "45 minutes"',
        'from "20" to "worked out"',
        'Planned date · Speech therapy (Mona) · Session 3: from "no day" to "09/04/2026"',
        'Extra sessions · Reads: from "1" to "0"',
        'Number of sessions · Reads: from "24" to "26"',
        'Subjects · Reads: A and B',
        'from "Special class" to "Partial inclusion"',
        'Likely reason · Shouts: from "To get attention" to "Sensory"',
        'Done · Visit: from "Not done" to "Done"',
        'Section: Family role',
        'Reason · Reads: The IEP ended',
        'IEP completed By the system ·',
        'Decision · Communication (20/04/2026): Stop',
        'How it ended: Because the next one was activated',
        'Prepared from the IEP that started on: 01/09/2025',
        'Session service that did not come along: Reads',
        'None was chosen.',
      ],
    },
  ])('have every text on the plan, its forms and its history ($language)', async (given) => {
    const page = await openPlan(started, given);
    for (const text of given.texts) expect(page.el.textContent).toContain(text);
    for (const text of given.changes) {
      expect(words(page.el.querySelector('app-history-card')!)).toContain(text);
    }
    expect(page.el.textContent).not.toMatch(RAW);

    for (const selector of ['app-present-level-editor', 'app-settings-card', 'app-note-card']) {
      page.el.querySelector<HTMLElement>(`${selector} .title button`)!.click();
      await page.tick();
      const part = page.el.querySelector(selector)!;
      expect(part.querySelector('form')).not.toBeNull();
      expect(part.textContent).not.toMatch(RAW);
    }
  });

  /** An objective in every state that the API gives, each with every button. */
  const everything: IepObjective = {
    ...objective,
    status: 'NotStarted',
    isBaselineCorrected: true,
    sourceDiagnoses: [entry('d1', 'توحد', 'Autism')],
    canEditWording: true,
    canStop: true,
    canMaster: true,
    canDecide: true,
  };
  const own = (id: string, state: 'Waiting' | 'Rejected' | 'Approved'): IepObjective => ({
    ...written,
    id,
    ownText: { ...written.ownText!, state, rejectReason: 'Too short', decidedBy: sara },
  });
  const states: IepObjective[] = [
    everything,
    { ...objective, id: 'percent', measurementType: 'PercentCorrect', minimumAttempts: 5 },
    { ...mastered, id: 'mastered', points: [] },
    {
      ...objective,
      id: 'stopped',
      status: 'Stopped',
      stop: { reason: 'Too hard', by: sara, at: '2026-04-01T08:00:00Z' },
      points: [{ ...started.skillServices[0].pointsWithoutObjective[0], id: 'p9', waitsFor: null }],
    },
    own('w', 'Waiting'),
    own('r', 'Rejected'),
    own('a', 'Approved'),
  ];
  const withStates: Iep = {
    ...started,
    academicServices: [
      {
        ...started.academicServices[0],
        objectives: states,
        pointsWithoutObjective: [
          {
            ...started.skillServices[0].pointsWithoutObjective[0],
            id: 'p8',
            waitsFor: 'Objective',
          },
        ],
      },
    ],
  };

  it.each([
    {
      ...arabic,
      marks: ['بصياغة خاصة، بانتظار اعتماد مشرف', 'تحتاج إلى هدف تدريسي', 'أُوقف هدفها'],
    },
    {
      ...english,
      marks: ['Own words, waiting for a Supervisor', 'Needs an objective', 'was stopped'],
    },
  ])(
    'have every text of an objective in each state and of its forms ($language)',
    async (given) => {
      const page = await openPlan(withStates, given);
      const services = page.el.querySelector('app-goals-card')!;
      for (const mark of given.marks) expect(services.textContent).toContain(mark);
      expect(services.textContent).not.toMatch(RAW);

      const item = services.querySelector('app-objective-item')!;
      const count = item.querySelectorAll('.actions button').length;
      expect(count).toBe(9);
      // All but the first and the last open a form.
      for (let i = 1; i < count - 1; i++) {
        item.querySelectorAll<HTMLElement>('.actions button')[i].click();
        await page.tick();
        expect(item.querySelector('form')).not.toBeNull();
        expect(item.textContent).not.toMatch(RAW);
        item.querySelector<HTMLElement>('form')!.dispatchEvent(new Event('submit'));
        await page.tick();
        expect(item.textContent).not.toMatch(RAW);
        item.querySelector<HTMLElement>('.form-actions button[type=button]')?.click();
        await page.tick();
      }
    },
  );

  it.each([
    { ...arabic, count: 'عرض أهداف الأعمار الأخرى (1)' },
    { ...english, count: 'Show other ages (1)' },
  ])('have every text of the offer and of own words ($language)', async (given) => {
    const page = await openPlan(withStates, given);
    const press = async (text: string, root: ParentNode = page.el) => {
      [...root.querySelectorAll<HTMLElement>('button')]
        .find((b) => words(b).startsWith(text))!
        .click();
      await page.tick();
    };
    const dialog = () => document.querySelector('mat-dialog-container')!;
    const texts = given.translations.iep;
    await press(texts.offer.fromCatalog);
    const offered = {
      ...objective,
      code: 'C1',
      domain: entry('com', 'التواصل', 'Communication'),
      subject: null,
      suggestedStrategy: null,
      ageRanges: [],
      pointIds: ['p8'],
      objectiveId: null,
    };
    page.http
      .expectOne((r) => r.url === `${IEP}/objective-offer`)
      .flush({
        objectives: [offered, { ...offered, id: 'c2', objectiveId: 'o1' }],
        otherAges: [{ ...offered, id: 'c3' }],
        otherAgesCount: 1,
      });
    await page.tick();
    expect(words(dialog())).toContain(given.count);
    expect(dialog().textContent).not.toMatch(RAW);
    await press(texts.ownText.write, dialog());
    for (let i = 0; i < 100 && !document.querySelector('app-write-objective-dialog'); i++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      await page.tick();
    }
    await press(texts.ownText.send, document.querySelector('app-write-objective-dialog')!);
    const writing = document.querySelector('app-write-objective-dialog')!;
    expect(words(writing)).toContain(texts.ownText.oneLanguage);
    expect(writing.textContent).not.toMatch(RAW);
  });

  /** Services in every state that the API gives. */
  const withServices: Iep = {
    ...started,
    services: {
      sessionServices: [
        speech,
        { ...speech, id: 'hand', totalSessions: 20, isTotalByHand: true },
        { ...speech, id: 'over', endDate: '2026-03-01', totalSessions: 4, hasEnded: true },
      ],
      supportServices: [{ ...social, outsideCentre: 'Hope' }],
      suggestedSupportServices: [
        suggested,
        {
          ...suggested,
          id: 'no',
          suggestion: { ...suggested.suggestion!, status: 'Rejected', decidedBy: sara },
        },
      ],
      responsibleWithoutService: [sara],
      medicalSupport: { staffNote: null, medications: { text: null } },
      canSuggest: true,
      canRemove: true,
    },
  };

  it.each([
    {
      ...arabic,
      texts: [
        'أو إزالتها ما دامت الخطة مسودة',
        'منتهية',
        'محدد يدويًا',
        'بانتظار قرار مشرف',
        'الأدوية',
      ],
    },
    {
      ...english,
      texts: [
        'removed while this is a draft',
        'Ended',
        'set by hand',
        'Waiting for a Supervisor',
        'Medications',
      ],
    },
  ])('have every text of the services and of their forms ($language)', async (given) => {
    const page = await openPlan(withServices, given);
    for (const text of given.texts) expect(page.el.textContent).toContain(text);
    expect(page.el.textContent).not.toMatch(RAW);
    const part = page.el.querySelector('app-services-part')!;
    let forms = 0;
    for (const item of part.querySelectorAll(
      'app-session-service-item, app-support-service-item',
    )) {
      const count = item.querySelectorAll('.actions button').length;
      for (let i = 0; i < count; i++) {
        const button = item.querySelectorAll<HTMLElement>('.actions button')[i];
        // These ask first, and have no form.
        const { common, iep } = given.translations;
        if (words(button).startsWith(iep.services.suggestions.approve)) continue;
        if (words(button).startsWith(common.remove)) continue;
        button.click();
        await page.tick();
        item.querySelector('form')!.dispatchEvent(new Event('submit'));
        await page.tick();
        expect(item.textContent).not.toMatch(RAW);
        forms++;
        // A total that is filled in already is sent at once.
        for (const sent of page.http.match((r) => r.method === 'PUT')) sent.flush(withServices);
        await page.tick();
        item.querySelector<HTMLElement>('.form-actions button[type=button]')?.click();
        await page.tick();
      }
    }
    // Four of each session service that runs, two of the one that ended, two of the support service, and the rejection.
    expect(forms).toBe(13);
  });

  it.each([
    {
      ...arabic,
      session: ['علاج النطق', 'منى'],
      support: 'دعم اجتماعي',
      totals: [
        [1, 'ويُزال معها الإجمالي المحدد يدويًا: جلسة واحدة.'],
        [2, 'ويُزال معها الإجمالي المحدد يدويًا: جلستان.'],
        [3, 'ويُزال معها الإجمالي المحدد يدويًا: 3 جلسات.'],
        [20, 'ويُزال معها الإجمالي المحدد يدويًا: 20 جلسة.'],
      ] as const,
    },
    {
      ...english,
      session: ['Speech therapy', 'Mona'],
      support: 'Social support',
      totals: [
        [1, 'The total set by hand, 1 session, goes with it.'],
        [20, 'The total set by hand, 20 sessions, goes with it.'],
      ] as const,
    },
  ])('ask in words before a service is removed ($language)', async (given) => {
    const byHand = given.totals.map(([totalSessions]) => ({
      ...speech,
      id: `hand-${totalSessions}`,
      totalSessions,
      isTotalByHand: true,
    }));
    const page = await openPlan(
      {
        ...withServices,
        services: { ...withServices.services, sessionServices: [speech, ...byHand] },
      },
      given,
    );
    const question = async (item: Element) => {
      const { common } = given.translations;
      await pressIn(page, item, common.remove);
      const text = words(inDialog());
      expect(text).not.toMatch(RAW);
      await pressIn(page, inDialog(), common.cancel);
      for (let i = 0; i < 100 && inDialog(); i++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
        await page.tick();
      }
      return text;
    };
    const [calculated, ...items] = page.el.querySelectorAll('app-session-service-item');
    const texts = given.translations.iep.services.remove;
    const [start] = texts.session.total.split('{{sessions}}');
    expect(await question(calculated)).not.toContain(start);
    for (const [i, [, also]] of given.totals.entries()) {
      const asked = await question(items[i]);
      for (const text of [texts.session.title, also, ...given.session]) {
        expect(asked).toContain(text);
      }
    }
    const support = page.el.querySelector('.support app-support-service-item')!;
    expect(await question(support)).toContain(given.support);
  });

  it.each([
    { ...arabic, name: /دواء|أدوية/ },
    { ...english, name: /medication/i },
  ])('do not name the medications to who does not get them ($language)', async (given) => {
    const read = { ...withServices, canEdit: false };
    const page = await open('/iep/ieps/i1', given);
    page.http.expectOne(IEP).flush({
      ...read,
      services: { ...read.services, medicalSupport: { staffNote: 'Has an inhaler' } },
    });
    await page.tick();
    const plan = page.el.querySelector('app-iep-page')!;
    expect(plan.textContent).toContain('Has an inhaler');
    expect(plan.textContent).not.toMatch(given.name);
  });

  it.each([
    { ...arabic, count: 'عرض خدمات الأعمار الأخرى (1)', step: '1 من 2:' },
    { ...english, count: 'Show other ages (1)', step: '1 of 2:' },
  ])('have every text of adding services ($language)', async (given) => {
    const page = await openPlan(withServices, given);
    const press = async (text: string, root: ParentNode = page.el) => {
      [...root.querySelectorAll<HTMLElement>('button')]
        .find((b) => words(b).startsWith(text))!
        .click();
      await page.tick();
    };
    const dialog = () => document.querySelector('mat-dialog-container')!;
    const texts = given.translations.iep.services;
    await press(texts.add.open);
    page.http.expectOne(`${IEP}/services/offer`).flush({
      services: [
        offeredService('sp', 'Speech', { isLinked: true }),
        offeredService('so', 'Social', { sessionMinutes: null, sessionsPerWeek: null }),
      ],
      otherAges: [offeredService('vo', 'Vocational')],
      otherAgesCount: 1,
    });
    await page.tick();
    expect(words(dialog())).toContain(given.count);
    for (const box of dialog().querySelectorAll<HTMLElement>('input[type=checkbox]')) box.click();
    await page.tick();
    expect(dialog().textContent).not.toMatch(RAW);
    dialog().querySelector<HTMLElement>('input[value=session]')!.click();
    await page.tick();
    dialog().querySelectorAll<HTMLElement>('input[value=support]')[1].click();
    await page.tick();
    await press(texts.offer.fillIn, dialog());
    expect(words(dialog())).toContain(given.step);
    dialog().querySelector('form')!.dispatchEvent(new Event('submit'));
    await page.tick();
    expect(dialog().textContent).not.toMatch(RAW);
    await press(texts.offer.skip, dialog());
    expect(words(dialog())).toContain(texts.activities);
    expect(dialog().textContent).not.toMatch(RAW);
  });

  /** Accommodations of every type and state, a placement, and session forms and files of each origin. */
  const withParts: Iep = {
    ...started,
    accommodations: {
      items: ACCOMMODATION_TYPES.map((type) => ({
        ...longerTime,
        id: type,
        type,
        note: 'Half more',
      })),
      suggested: [
        suggestedAccommodation,
        {
          ...suggestedAccommodation,
          id: 'no',
          suggestion: {
            ...suggestedAccommodation.suggestion!,
            id: 'z3',
            status: 'Rejected',
            decidedBy: sara,
            decidedAt: '2026-03-13T08:00:00Z',
          },
        },
      ],
      canSuggest: true,
    },
    placement: { kind: 'PartialInclusion', periodsPerWeek: 6, sharedActivities: null },
    sessionForms: [speechForm, { ...speechForm, id: 'f2', addedBy: sara }],
    classTimetable: timetable,
    earlierClassTimetables: [{ ...timetable, id: 'c1', replacedAt: '2026-03-12T08:00:00Z' }],
  };
  const pressIn = async (
    page: Awaited<ReturnType<typeof open>>,
    root: ParentNode,
    text: string,
  ) => {
    [...root.querySelectorAll<HTMLElement>('button')]
      .find((b) => words(b).startsWith(text))!
      .click();
    await page.tick();
  };
  const inDialog = () => document.querySelector('mat-dialog-container')!;

  it.each([
    { ...arabic, texts: ['التقنية المساعدة', 'بانتظار قرار مشرف', 'دمج جزئي', 'أرفقه النظام'] },
    {
      ...english,
      texts: [
        'Assistive technology',
        'Waiting for a Supervisor',
        'Partial inclusion',
        'by the system',
      ],
    },
  ])(
    'have every text of the accommodations, the placement, the session forms and the timetable ($language)',
    async (given) => {
      const page = await openPlan(withParts, given);
      const texts = given.translations.iep;
      for (const text of given.texts) expect(page.el.textContent).toContain(text);
      expect(page.el.textContent).not.toMatch(RAW);
      const item = page.el.querySelector('app-accommodation-item')!;
      await pressIn(page, item, texts.edit);
      item.querySelector<HTMLElement>('input[value=false]')!.click();
      await page.tick();
      page.http.expectOne((r) => r.url === '/api/v1/education/subjects/lookup').flush([]);
      await page.tick();
      item.querySelector('form')!.dispatchEvent(new Event('submit'));
      await page.tick();
      expect(words(item)).toContain(texts.accommodations.subjectNeeded);
      expect(item.textContent).not.toMatch(RAW);

      const placement = page.el.querySelector('app-placement-card')!;
      await pressIn(page, placement, texts.edit);
      expect(placement.querySelectorAll('mat-radio-button')).toHaveLength(4);
      expect(placement.textContent).not.toMatch(RAW);
    },
  );

  it.each([
    { ...arabic, count: 'عرض تسهيلات الأعمار الأخرى (1)', step: '1 من 1:' },
    { ...english, count: 'Show other ages (1)', step: '1 of 1:' },
  ])('have every text of adding accommodations ($language)', async (given) => {
    const page = await openPlan(started, given);
    const texts = given.translations.iep.accommodations;
    expect(page.el.textContent).toContain(texts.empty);
    await pressIn(page, page.el, texts.add.open);
    page.http.expectOne(`${IEP}/accommodations/offer`).flush({
      accommodations: [offeredAccommodation('lt', 'Longer time', { isLinked: true })],
      otherAges: [offeredAccommodation('ca', 'Calculator')],
      otherAgesCount: 1,
    });
    await page.tick();
    expect(words(inDialog())).toContain(given.count);
    inDialog().querySelector<HTMLElement>('input[type=checkbox]')!.click();
    await page.tick();
    expect(inDialog().textContent).not.toMatch(RAW);
    await pressIn(page, inDialog(), texts.offer.fillIn);
    expect(words(inDialog())).toContain(given.step);
    expect(inDialog().textContent).not.toMatch(RAW);
  });

  it.each([arabic, english])(
    'have every text of adding session forms ($language)',
    async (given) => {
      const page = await openPlan(withParts, given);
      await pressIn(page, page.el, given.translations.iep.sessionForms.add.open);
      page.http.expectOne(`${IEP}/session-forms/offer`).flush({
        sessionForms: [
          offeredForm('sf', 'Speech form', { discipline: entry('di', 'نطق', 'Speech') }),
          offeredForm('mf', 'Motor form', { isLinked: true }),
        ],
        otherAges: [offeredForm('of', 'Other form')],
        otherAgesCount: 1,
      });
      await page.tick();
      expect(inDialog().querySelectorAll('.offered button')).toHaveLength(1);
      expect(inDialog().textContent).not.toMatch(RAW);
    },
  );

  const measured = { id: 'o1', performance: objective.performance, status: null, isPending: true };
  const inSection = { ...addedSection, hasEntry: true };
  /** The four sections with an entry in every state. */
  const withSections: Iep = {
    ...started,
    status: 'Active',
    sections: {
      behaviourPlan: {
        section: inSection,
        entries: LIKELY_REASONS.map((likelyReason) => ({
          id: likelyReason,
          behaviour: 'Shouts',
          likelyReason,
          strategies: [entry('st1', 'النمذجة', 'Modelling')],
          responsible: mona,
          replacementBehaviour: 'Asks',
          whatToDo: 'Wait',
          objective: measured,
        })),
      },
      transitionPlan: {
        section: inSection,
        type: 'NextStage',
        expectedDate: '2026-09-01',
        actions: [false, true].map((isDone) => ({
          id: `a-${isDone}`,
          description: 'Visit',
          responsible: sara,
          dueDate: '2026-03-10',
          isDone,
          doneAt: isDone ? '2026-03-09T08:00:00Z' : null,
          doneBy: isDone ? sara : null,
        })),
      },
      familyRole: {
        section: inSection,
        practices: [
          {
            id: 'p1',
            objective: { ...measured, id: 'other', status: 'Stopped', isPending: false },
            instruction: { ar: 'اقرأ', en: 'Read' },
            isPrefilled: true,
          },
        ],
        doneMarks: [
          {
            id: 'd1',
            objectiveId: 'other',
            objective: { ar: 'يقرأ', en: 'Reads' },
            instruction: { ar: 'اقرأ', en: 'Read' },
            by: sara,
            at: '2026-03-20T08:00:00Z',
            note: 'Twice',
            photoName: 'reading.png',
          },
        ],
        contactHow: 'Phone',
        contactHowOften: null,
        guidance: null,
      },
      consultation: {
        section: inSection,
        entries: [
          {
            id: 'n1',
            heldOn: '2026-03-20',
            participants: 'Mona',
            topic: 'Seating',
            outcome: 'Front row',
            notes: 'Try it',
            addedBy: mona,
            addedAt: '2026-03-20T08:00:00Z',
            correctedBy: sara,
            correctedAt: '2026-03-21T08:00:00Z',
            canEdit: true,
          },
        ],
        canAddEntry: true,
      },
    },
  };

  it.each([
    {
      ...arabic,
      texts: ['متأخر', 'مأخوذ من الدليل', 'لا يراه ولي الأمر أبدًا', 'بصياغة خاصة، غير معتمد'],
    },
    {
      ...english,
      texts: ['Overdue', 'Filled in from the catalog', 'guardian never sees it', 'not approved'],
    },
  ])('have every text of the optional sections and of their forms ($language)', async (given) => {
    const page = await openPlan(withSections, given);
    const part = page.el.querySelector('app-optional-sections')!;
    for (const text of given.texts) expect(part.textContent).toContain(text);
    expect(part.textContent).not.toMatch(RAW);
    const { iep: texts } = given.translations;
    let forms = 0;
    const tryForm = async (root: Element, button: HTMLElement) => {
      button.click();
      await page.tick();
      expect(root.textContent).not.toMatch(RAW);
      root.querySelector('form')!.dispatchEvent(new Event('submit'));
      await page.tick();
      expect(root.textContent).not.toMatch(RAW);
      forms++;
      root.querySelector<HTMLElement>('.form-actions button[type=button]')?.click();
      await page.tick();
    };
    for (const button of [
      texts.behaviour.add,
      texts.transition.addAction,
      texts.family.add,
      texts.consultation.add,
    ]) {
      const found = [...part.querySelectorAll<HTMLElement>('.title button')].find((b) =>
        words(b).startsWith(button),
      )!;
      await tryForm(found.closest('app-section-card')!, found);
    }
    for (const item of part.querySelectorAll('app-section-entry')) {
      await tryForm(item, item.querySelector<HTMLElement>('.actions button')!);
    }
    // Four new entries, and the four behaviours, the plan, its two actions, the contact, the practice and the consultation.
    expect(forms).toBe(14);
  });

  it.each([arabic, english])(
    'have every text of sections that are empty or hidden ($language)',
    async (given) => {
      const required = { ...addedSection, state: 'Required' as const };
      const page = await openPlan(
        {
          ...started,
          sections: {
            ...noSections,
            transitionPlan: { ...noSections.transitionPlan, section: required },
            consultation: { ...noSections.consultation, section: required },
          },
        },
        given,
      );
      const part = page.el.querySelector('app-optional-sections')!;
      const { sections, transition, consultation } = given.translations.iep;
      for (const text of [
        sections.needed,
        sections.hide,
        sections.add.FamilyRole,
        transition.empty,
        consultation.fromActive,
      ]) {
        expect(part.textContent).toContain(text);
      }
      expect(part.textContent).not.toMatch(RAW);
    },
  );

  /** Everything that can stand in the way of an activation, or be worth knowing before it. */
  const blocked: IepActivation = {
    ...ready,
    missing: [
      'Placement',
      'ApprovedObjective',
      'SessionService',
      'BehaviourPlan',
      'TransitionPlan',
      'FamilyRole',
    ],
    warnings: [
      ...(['NotEligible', 'UnderObservation'] as const).map((outcome) => ({
        kind: 'NoLongerEligible' as const,
        specialization: null,
        diagnosis: { id: 'e7', outcome },
      })),
      { kind: 'NoAccommodation', specialization: null, diagnosis: null },
      { kind: 'NoSupportService', specialization: null, diagnosis: null },
      { kind: 'NoConsultation', specialization: null, diagnosis: null },
      {
        kind: 'UncoveredSpecialization',
        specialization: entry('x1', 'نطق', 'Speech'),
        diagnosis: null,
      },
    ],
    activeIepId: 'i0',
    ends: {
      id: 'i0',
      startDate: '2025-09-01',
      endDate: '2026-04-30',
      rejected: [
        { kind: 'PendingObjective', id: 'o7', name: objective.performance, section: null },
      ],
      unfinished: [{ kind: 'EmptySection', id: null, name: null, section: 'Consultation' }],
    },
  };

  it.each([
    {
      ...arabic,
      texts: [
        'لم يُختر مكان التعلم.',
        'نهاية الفصل الثالث',
        'المعلومات الطبية',
        'نطق',
        'غير مؤهل',
        'تحت الملاحظة',
      ],
    },
    {
      ...english,
      texts: [
        'No placement is chosen.',
        'end of Third term',
        'Medical information',
        'Speech',
        'Not eligible',
        'Under observation',
      ],
    },
  ])('have every text of an activation ($language)', async (given) => {
    const page = await openPlan(started, given);
    const texts = given.translations.iep.activation;
    page.http.expectOne(`${IEP}/activation`).flush(blocked);
    await page.tick();
    const card = page.el.querySelector('app-activation-card')!;
    expect(card.textContent).not.toMatch(RAW);
    await pressIn(page, card, texts.open);
    for (const text of given.texts) expect(words(inDialog())).toContain(text);
    expect(words(inDialog())).toContain(texts.blocked.missing);
    expect(words(inDialog())).toContain(texts.ends.title);
    expect(words(inDialog())).toContain(texts.ends.confirm);
    inDialog().querySelector<HTMLElement>('input[value=other]')!.click();
    await page.tick();
    expect(inDialog().textContent).not.toMatch(RAW);
  });

  it.each([
    { ...arabic, left: 'لم يعد الطالب متقدمًا أو مسجلًا' },
    { ...english, left: 'no longer an applicant or enrolled' },
  ])('say in words that the student left ($language)', async (given) => {
    const page = await openPlan(started, given);
    const texts = given.translations.iep.activation;
    page.http.expectOne(`${IEP}/activation`).flush({ ...ready, missing: ['StudentLeft'] });
    await page.tick();
    const card = page.el.querySelector('app-activation-card')!;
    expect(words(page.el.querySelector('app-activation-needs')!)).toContain(given.left);
    await pressIn(page, card, texts.open);
    expect(words(inDialog())).toContain(given.left);
    expect(words(inDialog())).toContain(texts.blocked.studentLeft);
    expect(inDialog().textContent).not.toMatch(RAW);
  });

  it.each([
    { ...arabic, ended: 'اختر آخر يوم بنفسك' },
    { ...english, ended: 'Choose the last day yourself' },
  ])('ask in words for an end date that nobody proposes ($language)', async (given) => {
    const page = await openPlan(started, given);
    const texts = given.translations.iep.activation;
    page.http
      .expectOne(`${IEP}/activation`)
      .flush({ ...ready, missing: ['Placement'], endDate: null, termEnds: [] });
    await page.tick();
    await pressIn(page, page.el.querySelector('app-activation-card')!, texts.open);
    expect(words(inDialog())).toContain(given.ended);
    expect(words(inDialog())).toContain(texts.blocked.missing);
    expect(inDialog().textContent).not.toMatch(RAW);
  });

  it.each([
    { ...arabic, view: 'الخدمات والتقدم', outside: 'خارج تواريخ الخطة' },
    { ...english, view: 'Services and Progress', outside: 'outside the dates of the IEP' },
  ])(
    "have every text of an Active IEP, the guardian's parts and the team meeting ($language)",
    async (given) => {
      const replaced = { ...teamMeeting.signedCopy!, replacedAt: '2026-03-13T08:00:00Z' };
      const page = await openPlan(
        {
          ...activated,
          services: {
            ...activated.services,
            sessionServices: [{ ...speech, startDate: '2026-09-01', totalSessions: 0 }],
          },
          teamMeeting: { ...teamMeeting, earlierCopies: [replaced] },
        },
        given,
      );
      const texts = given.translations.iep;
      expect(page.el.textContent).toContain(given.outside);
      expect(page.el.textContent).not.toMatch(RAW);
      const view = page.el.querySelector('app-guardian-view-card')!;
      expect(words(view)).toContain(given.view);
      const meeting = page.el.querySelector('app-team-meeting-card')!;
      for (const card of [view, meeting]) {
        await pressIn(page, card, texts.edit);
        expect(card.textContent).not.toMatch(RAW);
      }
      expect(view.querySelectorAll('mat-checkbox')).toHaveLength(14);
      expect(words(view)).toContain(texts.guardianView.readPresentLevel);
    },
  );

  it.each([
    { ...arabic, goal: 'الأكاديمي - لغتي', decision: 'استمرار' },
    { ...english, goal: 'Academic - Arabic language', decision: 'Continue' },
  ])('have every text of the reviews and of their forms ($language)', async (given) => {
    const file = { ...timetable, id: 'v2', fileName: 'notes.pdf' };
    const full = {
      ...review,
      correctedBy: mona,
      correctedAt: '2026-04-22T08:00:00Z',
      file,
      earlierFiles: [{ ...file, id: 'v1', replacedAt: '2026-04-20T08:00:00Z' }],
      views: [{ ...review.views[0], changedAt: '2026-04-23T08:00:00Z', canEdit: true }],
    };
    const page = await openPlan(
      {
        ...activated,
        reviews: {
          items: [full, { ...review, id: 'r0', views: [], canAddView: true }],
          canRecord: true,
        },
        canStartReDiagnosis: true,
      },
      given,
    );
    const card = page.el.querySelector('app-reviews-card')!;
    const { edit, reviews } = given.translations.iep;
    expect(words(card)).toContain(given.goal);
    expect(words(card)).toContain(given.decision);
    expect(card.textContent).not.toMatch(RAW);
    for (const [root, open] of [
      [card, reviews.record],
      [card.querySelector('app-review-views')!, reviews.view.change],
      [card.querySelectorAll('app-review-views')[1], reviews.view.add],
      [card.querySelector('app-review-item')!, edit],
    ] as const) {
      await pressIn(page, root, open);
      const form = root.querySelector('.form form')!;
      form.dispatchEvent(new Event('submit'));
      await page.tick();
      expect(root.textContent).not.toMatch(RAW);
      root.querySelector<HTMLElement>('.form .form-actions button[type=button]')?.click();
      await page.tick();
    }
  });

  it.each([arabic, english])(
    'say on an Active IEP that a review is optional ($language)',
    async (given) => {
      const page = await openPlan(activated, given);
      const card = page.el.querySelector('app-reviews-card')!;
      expect(words(card)).toContain(given.translations.iep.reviews.optional);
      expect(card.textContent).not.toMatch(RAW);
      for (const { reviews } of [arIep, enIep]) {
        expect(reviews.remove.message).toContain('{{name}}');
      }
    },
  );

  it.each([arabic, english])(
    'say on a Draft that the guardian sees nothing yet, and that the meeting is optional ($language)',
    async (given) => {
      const page = await openPlan(
        { ...started, teamMeeting: { ...teamMeeting, signedCopy: null } },
        given,
      );
      const { settingsCard, teamMeeting: texts } = given.translations.iep;
      expect(page.el.textContent).toContain(settingsCard.guardianHint);
      expect(page.el.textContent).toContain(texts.copy.none);
      expect(page.el.textContent).not.toMatch(RAW);
    },
  );

  it('say in both languages that the actions go with the plan, and what an objective leaves', () => {
    expect(arIep.transition.remove.message).toContain('كل إجراءاتها');
    expect(enIep.transition.remove.message).toContain('all its actions');
    for (const { actions, ownText } of [arIep, enIep]) {
      expect(actions.remove.message).toContain('{{also}}');
      expect(ownText.withdrawal.message).toContain('{{also}}');
      expect(Object.keys(actions.remove.also)).toEqual(['both', 'family', 'behaviour']);
    }
  });

  /** Everything that can be unfinished near the end, waiting on the IEP itself too. */
  const nearItsEnd = (endsInDays: number | null): Iep => ({
    ...activated,
    services: { ...activated.services, suggestedSupportServices: [suggested] },
    accommodations: { ...activated.accommodations, suggested: [suggestedAccommodation] },
    ending: {
      period: endsInDays === null ? 'Grace' : 'Notice',
      endsInDays,
      completesOn: '2026-07-03',
      unfinished: [
        ...(
          [
            'PendingObjective',
            'SupportServiceSuggestion',
            'AccommodationSuggestion',
            'ObjectiveWithoutResponsible',
          ] as const
        ).map((kind) => ({ kind, id: kind, name: objective.performance, section: null })),
        ...(['BehaviourPlan', 'TransitionPlan', 'FamilyRole', 'Consultation'] as const).map(
          (section) => ({ kind: 'EmptySection' as const, id: null, name: null, section }),
        ),
      ],
    },
  });

  it.each([
    {
      ...arabic,
      // One for each plural form of Arabic.
      days: [
        [0, 'اليوم هو آخر يوم في الخطة'],
        [1, 'تنتهي الخطة بعد يوم واحد'],
        [2, 'تنتهي الخطة بعد يومين'],
        [3, 'تنتهي الخطة بعد 3 أيام'],
        [14, 'تنتهي الخطة بعد 14 يومًا'],
        [100, 'تنتهي الخطة بعد 100 يوم'],
        [null, 'مضى تاريخ النهاية'],
      ] as const,
    },
    {
      ...english,
      days: [
        [0, 'Today is the last day'],
        [1, 'Ends in 1 day'],
        [2, 'Ends in 2 days'],
        [14, 'Ends in 14 days'],
        [null, 'End date passed'],
      ] as const,
    },
  ])('say where an Active IEP stands near its end ($language)', async (given) => {
    for (const [days, text] of given.days) {
      const page = await openPlan(nearItsEnd(days), given);
      const card = page.el.querySelector('app-end-card')!;
      expect(words(card.querySelector('h2')!)).toBe(text);
      expect(card.querySelectorAll('li')).toHaveLength(8);
      expect(card.textContent).not.toMatch(RAW);
      TestBed.resetTestingModule();
    }
  });

  it.each([arabic, english])(
    'have every text of extending and ending an IEP, with no button that only says "Cancel" to cancel it ($language)',
    async (given) => {
      const page = await openPlan(nearItsEnd(3), given);
      const { ending } = given.translations.iep;
      for (const item of ['extend', 'complete', 'cancel'] as const) {
        page.el.querySelector<HTMLElement>('app-page-header [aria-haspopup=menu]')!.click();
        await page.tick();
        const items = [...document.querySelectorAll<HTMLElement>('[mat-menu-item]')];
        items.find((i) => words(i) === ending[item].open)!.click();
        await page.tick();
        expect(words(inDialog())).toContain(ending[item].whatItDoes);
        inDialog().querySelector('form')!.dispatchEvent(new Event('submit'));
        await page.tick();
        expect(inDialog().textContent).not.toMatch(RAW);
        const texts = [...inDialog().querySelectorAll('button')].map(words);
        if (item !== 'extend') expect(texts).not.toContain(given.translations.common.cancel);
        inDialog().querySelector<HTMLElement>('[mat-dialog-close]')!.click();
        for (let i = 0; i < 100 && inDialog(); i++) {
          await new Promise((resolve) => setTimeout(resolve, 10));
          await page.tick();
        }
      }
    },
  );

  const byTheEnd = {
    rejectCode: 'IepEnded' as const,
    decidedBy: null,
    decidedAt: '2026-06-01T08:00:00Z',
  };
  /** Two that ended, one with hardly anything in it, and one with something that the system rejected. */
  const ended: Iep[] = [
    {
      ...completed,
      ended: { how: 'ByItself', at: '2026-07-03T00:10:00Z', by: null, reason: null },
      services: {
        ...completed.services,
        suggestedSupportServices: [
          {
            ...suggested,
            suggestion: { ...suggested.suggestion!, status: 'Rejected', ...byTheEnd },
          },
        ],
      },
      skillServices: [
        {
          ...completed.skillServices[0],
          objectives: [
            { ...written, ownText: { ...written.ownText!, state: 'Rejected', ...byTheEnd } },
          ],
        },
      ],
    },
    {
      ...completed,
      status: 'Cancelled',
      ended: { how: 'Cancelled', at: '2026-06-01T08:00:00Z', by: sara, reason: 'By mistake' },
    },
  ];

  it.each([
    {
      ...arabic,
      texts: [
        ['هذه الخطة مكتملة', 'انتهت تلقائيًا بعد فترة السماح', 'انتهت الخطة · 01/06/2026'],
        ['هذه الخطة ملغاة', 'سارة', 'لم يُسجل شيء.'],
      ],
      // But for the heading of the optional sections.
      toCome: /بعد\.|(?<!الأقسام ال)اختياري/,
    },
    {
      ...english,
      texts: [
        ['This IEP is completed', 'By itself, after the grace', 'The IEP ended · 01/06/2026'],
        ['This IEP is cancelled', 'Sara', 'Nothing was recorded.'],
      ],
      toCome: /\byet\b|optional(?! sections)/i,
    },
  ])('have every text of an IEP that ended ($language)', async (given) => {
    for (const [i, iep] of ended.entries()) {
      const page = await open('/iep/ieps/i1', given);
      page.http.expectOne(IEP).flush(iep);
      await page.tick();
      const plan = page.el.querySelector('app-iep-page')!;
      for (const text of given.texts[i]) expect(words(plan)).toContain(text);
      expect(plan.textContent).not.toMatch(RAW);
      // Nothing is still to come.
      expect(plan.textContent).not.toMatch(given.toCome);
      TestBed.resetTestingModule();
    }
  });

  const before = {
    id: 'i0',
    status: 'Active' as const,
    startDate: '2025-09-01',
    endDate: '2026-04-30',
  };
  const offered: ObjectiveToCarry = {
    ...objective,
    domain: entry('acd', 'الأكاديمي', 'Academic'),
    subject: null,
    status: 'Stopped',
    stop: { reason: 'Too hard', by: sara, at: '2026-04-01T08:00:00Z' },
    isTicked: false,
    responsible: null,
    points: [objective.performance],
    objectiveId: null,
  };

  it.each([
    { ...arabic, from: 'الخطة من 01/09/2025 إلى 30/04/2026' },
    { ...english, from: 'IEP from 01/09/2025 to 30/04/2026' },
  ])('have every text of what came from the IEP before ($language)', async (given) => {
    const kinds = [
      ...LEFT_OUT,
      ...NEEDS_SOMEBODY,
      ...ENDS_BEFORE,
      'AgeRange',
      'LeftOutToy',
      'Something',
    ];
    const name = given.language === 'ar' ? 'يقرأ عشر كلمات' : 'Reads ten words';
    const page = await openPlan(
      {
        ...started,
        preparedFrom: before,
        carriedOver: {
          toSettle: kinds.map((kind) => ({ kind, id: null, name: objective.performance })),
          offersObjectives: true,
          objectivesChosenAt: null,
        },
      },
      given,
    );
    const { objectives, settle, leftOut } = given.translations.iep.carriedOver;
    const card = page.el.querySelector('app-carried-over-card')!;
    expect(words(card)).toContain(given.from);
    expect(card.querySelectorAll('li')).toHaveLength(kinds.length);
    for (const text of [settle.other, leftOut.other, settle.SessionServiceEnds]) {
      expect(words(card)).toContain(text.replace('{{name}}', name));
    }
    expect(card.textContent).not.toMatch(RAW);
    await pressIn(page, card, objectives.open);
    page.http.expectOne(`${IEP}/carry-over`).flush({
      preparedFrom: before,
      objectivesChosenAt: null,
      objectives: [offered, { ...offered, id: 'o2', objectiveId: 'o1' }],
    });
    await page.tick();
    for (const text of [objectives.noMastered, objectives.none, objectives.onTheIep]) {
      expect(words(inDialog())).toContain(text);
    }
    expect(inDialog().textContent).not.toMatch(RAW);
  });

  it.each([arabic, english])(
    'have every text of the next IEP, of reopening and of deleting ($language)',
    async (given) => {
      const { next, reopen, deletion } = given.translations.iep;
      const page = await open('/iep/students/s1', given);
      page.http.expectOne(`${API}/students/s1/ieps`).flush([
        { ...summary, status: 'Active', canPrepareNext: true },
        { ...summary, id: 'i0', status: 'Completed', canReopen: true },
      ]);
      await page.tick();
      await pressIn(page, page.el, next.prepare.open);
      expect(words(inDialog())).toContain(next.prepare.message);
      expect(inDialog().textContent).not.toMatch(RAW);
      TestBed.resetTestingModule();

      const end = await open('/iep/ieps/i1', given);
      end.http.expectOne(IEP).flush({
        ...completed,
        ended: { ...completed.ended!, how: 'NextActivated' },
        canReopen: true,
      });
      await end.tick();
      const card = end.el.querySelector('app-end-card')!;
      expect(words(card)).toContain(given.translations.iep.ended.how.NextActivated);
      await pressIn(end, card, reopen.open);
      expect(words(inDialog())).toContain(reopen.staysRejected);
      expect(words(inDialog())).toContain(
        given.language === 'ar'
          ? 'إذا كان للخطة تقرير ختامي، فمسودته تُستبعد، والمنشور منه يحمل علامة «نسخة أقدم» إلى أن يصدر تقرير جديد.'
          : 'If there is a final report, its draft is discarded, and a published one is marked "Older version" until a new one follows.',
      );
      inDialog().querySelector('form')!.dispatchEvent(new Event('submit'));
      await end.tick();
      expect(inDialog().textContent).not.toMatch(RAW);
      TestBed.resetTestingModule();

      const draftPage = await openPlan({ ...started, canDelete: true }, given);
      draftPage.el.querySelector<HTMLElement>('app-page-header [aria-haspopup=menu]')!.click();
      await draftPage.tick();
      const items = [...document.querySelectorAll<HTMLElement>('[mat-menu-item]')];
      items.find((i) => words(i) === deletion.open)!.click();
      await draftPage.tick();
      expect(words(inDialog())).toContain(deletion.whatItDoes);
      expect(inDialog().textContent).not.toMatch(RAW);
      const reason = inDialog().querySelector('textarea')!;
      reason.value = 'x';
      reason.dispatchEvent(new Event('input'));
      inDialog().querySelector('form')!.dispatchEvent(new Event('submit'));
      await draftPage.tick();
      draftPage.http
        .expectOne(`${IEP}/delete`)
        .flush(
          { code: 'iep.deletion.in_use', keeps: ['Attachment', 'Review', 'Toy'] },
          { status: 409, statusText: 'Conflict' },
        );
      await draftPage.tick();
      expect(words(inDialog())).toContain(deletion.keeps.other);
      expect(inDialog().textContent).not.toMatch(RAW);
    },
  );

  it('say why the system rejected an objective in the same words on the home page', () => {
    expect([arHome.rejectCodes, enHome.rejectCodes]).toEqual([
      arIep.rejectCodes,
      enIep.rejectCodes,
    ]);
  });

  it.each([
    {
      ...arabic,
      kinds: 'لا تحسّن وبلا جلسات',
      why: [
        'يحتاج إلى مراجعة لا نتيجة أفضل مما سبق في آخر 4 جلسات. منذ 09/04/2026',
        'لم يُعمل عليه في أي جلسة منذ 21 يومًا أو أكثر.',
      ],
    },
    {
      ...english,
      kinds: 'No improvement and No session',
      why: [
        'Needs review No better result than before in the last 4 sessions. Since 09/04/2026',
        'Not worked on in a session for 21 days or more.',
      ],
    },
  ])('have every text of an objective that needs review ($language)', async (given) => {
    const answer = { by: sara, at: '2026-04-10T08:00:00Z', note: null };
    const flag = { id: 'f1', kind: 'NoImprovement', since: '2026-04-09', answer } as const;
    const noted = {
      ...flag,
      id: 'f2',
      kind: 'NoSession',
      answer: { ...answer, note: 'Cards' },
    } as const;
    const flagged = inProgress({ ...worked, reviewFlags: [flag, noted] });
    const numbers = { sessionsWithoutImprovement: 4, daysWithoutSession: 21 };
    const settings = { ...flagged.settings, ...numbers };
    const page = await openPlan({ ...flagged, skillServices: [], settings }, given);
    const { review } = given.translations.iep;
    const flags = () => [...page.el.querySelectorAll('app-review-flag')];
    given.why.forEach((why, i) => expect(words(flags()[i])).toContain(why));
    expect(words(flags()[0])).toContain(review.changed);
    expect(words(flags()[1])).toContain(review.willTry);
    for (const [open, hint] of [
      [review.answer.open, review.answer.hint],
      [review.dismiss.open, review.dismiss.hint],
      [review.change, review.changeHint.replace('{{kinds}}', given.kinds)],
    ]) {
      await pressIn(page, flags()[0], open);
      const item = page.el.querySelector('app-objective-item')!;
      expect(words(item.querySelector('.form')!)).toContain(hint);
      expect(item.textContent).not.toMatch(RAW);
      item.querySelector<HTMLElement>('.form .form-actions button')!.click();
      await page.tick();
    }
  });

  // N and D can be any number. After a preposition the Arabic two has another form than alone.
  it.each([
    {
      ...arabic,
      sessions: ['آخر جلسة.', 'آخر جلستين.', 'آخر 3 جلسات.', 'آخر 11 جلسة.'],
      days: ['منذ يوم واحد أو', 'منذ يومين أو', 'منذ 3 أيام أو', 'منذ 11 يومًا أو'],
    },
    {
      ...english,
      sessions: ['last session.', 'last 2 sessions.', 'last 3 sessions.', 'last 11 sessions.'],
      days: ['for 1 day or', 'for 2 days or', 'for 3 days or', 'for 11 days or'],
    },
  ])('say after how many sessions or days an objective needs review ($language)', async (given) => {
    const flag = { id: 'f1', kind: 'NoImprovement', since: '2026-04-09', answer: null } as const;
    const reviewFlags = [flag, { ...flag, id: 'f2', kind: 'NoSession' } as const];
    const flagged = inProgress({ ...worked, reviewFlags });
    for (const [i, n] of [1, 2, 3, 11].entries()) {
      const numbers = { sessionsWithoutImprovement: n, daysWithoutSession: n };
      const page = await openPlan(
        { ...flagged, skillServices: [], settings: { ...flagged.settings, ...numbers } },
        given,
      );
      const flags = [...page.el.querySelectorAll('app-review-flag')];
      expect(words(flags[0])).toContain(given.sessions[i]);
      expect(words(flags[1])).toContain(given.days[i]);
      TestBed.resetTestingModule();
    }
  });

  it.each([
    {
      ...arabic,
      status: 'تحققت القاعدة',
      progress: 'التقدم: 58.3% أحدث نتيجة: 8 / 10 · 09/04/2026',
      basedOn: 'بناءً على جلستين',
      average: 'متوسط التقدم: 41.7% · الأهداف التدريسية المتقنة: 3 من 5',
      changes: ['أصبحت القيمة المستهدفة 10 / 10.', 'أصبحت قاعدة الإتقان: جلستان'],
      target: ['القيمة', 'المستهدفة'],
    },
    {
      ...english,
      status: 'Rule met',
      progress: 'Progress: 58.3% Latest result: 8 / 10 · 09/04/2026',
      basedOn: 'Based on 2 sessions',
      average: 'Average progress: 41.7% · 3 of 5 objectives mastered',
      changes: ['The target became 10 / 10.', 'The mastery rule became: 2 sessions'],
      target: ['Target'],
    },
  ])('have every text of the progress and of its chart ($language)', async (given) => {
    drawnAt(300);
    const page = await openPlan(inProgress({ ...worked, status: 'RuleMet' }), given);
    const { chart, progress } = given.translations.iep;
    const item = page.el.querySelector('app-objective-item')!;
    expect(words(item.querySelector('.marks')!)).toBe(given.status);
    for (const text of [progress.ruleMet, given.progress, given.basedOn])
      expect(words(item)).toContain(text);
    expect(words(page.el.querySelector('.facts')!)).toContain(given.average);
    await pressIn(page, item, chart.open);
    page.http.expectOne(`${IEP}/objectives/o1/chart`).flush({
      ...chartOfWorked,
      followUpChecks: [{ ...chartOfWorked.points[0], sessionId: 'x4' }],
      changes: [
        ...chartOfWorked.changes,
        { date: '2026-04-09', what: 'Baseline', value: null, masteryRule: null },
      ],
    });
    await page.tick();
    expect(document.documentElement.dir).toBe(given.dir);
    const drawing = inDialog().querySelector('svg')!;
    expect(drawing.closest('[dir]')!.getAttribute('dir')).toBe('ltr');
    expect([...drawing.querySelector('.end')!.children].map(words)).toEqual(given.target);
    for (const text of [
      ...given.changes,
      chart.changes.NoBaseline,
      chart.belowMinimum,
      chart.followUpCheck,
    ])
      expect(words(inDialog())).toContain(text);
    expect(inDialog().textContent).not.toMatch(RAW);
    vi.unstubAllGlobals();
  });

  it.each([
    {
      ...arabic,
      shown: [
        'فحص المتابعة في 08/05/2026',
        'حان فحص المتابعة',
        'المهارة ما زالت ثابتة 7 / 10 · 10/05/2026',
        'أقل من القيمة المستهدفة في فحص المتابعة 7 / 10 · 10/05/2026',
        'أعلى من القيمة المستهدفة في فحص المتابعة',
        'فحص المتابعة 7 / 10 · 10/05/2026 المحاولات أقل من أن',
      ],
      question: 'ولا تُحسب لقاعدة الإتقان بعد ذلك إلا الجلسات الجديدة.',
    },
    {
      ...english,
      shown: [
        'Check again on 08/05/2026',
        'Follow-up check due',
        'Still holding 7 / 10 · 10/05/2026',
        'Below the target in the follow-up check 7 / 10 · 10/05/2026',
        'Above the target in the follow-up check',
        'Follow-up check 7 / 10 · 10/05/2026 Too few attempts',
      ],
      question: 'only new sessions count toward the mastery rule',
    },
  ])('have every text of a Mastered objective and of its check ($language)', async (given) => {
    const waiting = mastered.mastery!.followUpCheck!;
    const result = { value: 7, date: '2026-05-10' };
    const checks = [
      waiting,
      { ...waiting, isDue: true },
      { ...waiting, result, isHolding: true },
      { ...waiting, result, isHolding: false },
      { ...waiting, result, isHolding: false },
      { ...waiting, result, isBelowMinimum: true },
    ];
    const objectives = checks.map((followUpCheck, i): IepObjective => ({
      ...mastered,
      id: `m${i}`,
      direction: i === 4 ? 'LowerIsBetter' : null,
      mastery: { ...mastered.mastery!, reason: 'At home', followUpCheck },
    }));
    const iep = inProgress(...objectives, { ...worked, status: 'RuleMet' });
    const goal = { ...iep.academicServices[0], isMastered: true };
    const page = await openPlan({ ...iep, academicServices: [goal] }, given);
    const { objectives: texts, actions } = given.translations.iep;
    const items = [...page.el.querySelectorAll('app-objective-item')];
    given.shown.forEach((text, i) => {
      const check = items[i].querySelector('app-follow-up-check')!;
      expect([...check.children].map(words).join(' ') || words(check)).toContain(text);
      expect(words(items[i])).toContain(texts.masteryReason);
    });
    expect(words(page.el.querySelector('.goal app-progress-average app-tag')!)).toBe(
      texts.statuses.Mastered,
    );
    expect(page.el.textContent).not.toMatch(RAW);

    await pressIn(page, items[0], actions.reopen.open);
    expect(words(inDialog())).toContain(given.question);
    expect(inDialog().textContent).not.toMatch(RAW);
    inDialog().querySelector<HTMLElement>('button')!.click();
    await pressIn(page, items[0], given.translations.iep.edit);
    expect(words(items[0])).toContain(texts.staysMastered);
    expect(items[0].textContent).not.toMatch(RAW);
    await pressIn(page, items[6], actions.confirm.open);
    expect(words(document.body)).toContain(actions.confirm.title);
  });

  it.each([arabic, english])('have every text of a new Draft ($language)', async (given) => {
    const page = await open('/iep/students/s1', given);
    page.http
      .expectOne(`${API}/students/s1/ieps`)
      .flush([{ ...summary, status: 'Cancelled', canMakeNewDraft: true }]);
    await page.tick();
    const { newDraft } = given.translations.iep.list;
    await pressIn(page, page.el, newDraft.open);
    expect(words(inDialog())).toContain(newDraft.message);
    expect(inDialog().textContent).not.toMatch(RAW);
  });

  it.each([arabic, english])('have every text of the other statuses ($language)', async (given) => {
    const page = await open('/iep/students/s1', given);
    const statuses = ['Draft', 'Active', 'Completed', 'Cancelled'] as const;
    page.http
      .expectOne(`${API}/students/s1/ieps`)
      .flush(statuses.map((status) => ({ ...summary, id: status, status })));
    await page.tick();
    expect(page.el.querySelectorAll('.card')).toHaveLength(4);
    expect(page.el.textContent).not.toMatch(RAW);
  });

  it.each([
    'iep.students.not_found',
    'iep.ieps.not_found',
    'iep.ieps.supervisor_only',
    'iep.ieps.not_open',
    'iep.ieps.not_draft',
    'iep.ieps.template_draft_only',
    'iep.ieps.age_range_not_offered',
    'iep.ieps.template_not_offered',
    'iep.present_levels.not_found',
    'iep.present_levels.already_added',
    'iep.present_levels.domain_not_offered',
    'iep.points.not_found',
    'iep.points.has_objective',
    'iep.objectives.not_found',
    'iep.objectives.not_yours',
    'iep.objectives.read_only',
    'iep.objectives.already_added',
    'iep.objectives.not_offered',
    'iep.objectives.not_for_points',
    'iep.objectives.points_needed',
    'iep.objectives.strategy_not_offered',
    'iep.objectives.responsible_without_access',
    'iep.objectives.baseline_out_of_range',
    'iep.objectives.baseline_in_future',
    'iep.objectives.stop_active_only',
    'iep.objectives.remove_draft_only',
    'iep.objectives.pending',
    'iep.objectives.master_active_only',
    'iep.objectives.mastery_reason_needed',
    'iep.objectives.not_mastered',
    'iep.session_results.before_check',
    'iep.objectives.not_pending',
    'iep.objectives.not_waiting',
    'iep.goals.domain_not_offered',
    'iep.goals.subject_needed',
    'iep.goals.subject_not_offered',
    'iep.services.not_found',
    'iep.services.not_offered',
    'iep.services.mode_not_offered',
    'iep.services.entry_draft_only',
    'iep.services.ended',
    'iep.services.provider_not_on_care_team',
    'iep.services.responsible_not_staff',
    'iep.suggestions.not_found',
    'iep.suggestions.care_team_only',
    'iep.suggestions.decided',
    'iep.accommodations.not_found',
    'iep.accommodations.not_offered',
    'iep.accommodations.already_added',
    'iep.accommodations.subject_not_offered',
    'iep.session_forms.not_found',
    'iep.session_forms.not_offered',
    'iep.session_forms.already_added',
    'iep.class_timetable.not_found',
    'iep.class_timetable.file_type',
    'iep.class_timetable.file_too_large',
    'iep.sections.not_added',
    'iep.sections.in_settings',
    'iep.sections.not_empty',
    'iep.behaviour_plan.not_found',
    'iep.behaviour_plan.strategy_not_offered',
    'iep.behaviour_plan.responsible_not_on_care_team',
    'iep.behaviour_plan.objective_not_quantity',
    'iep.transition_plan.not_found',
    'iep.transition_plan.action_not_found',
    'iep.transition_plan.responsible_not_staff',
    'iep.family_role.not_found',
    'iep.family_role.already_added',
    'iep.family_role.objective_pending',
    'iep.consultation.not_found',
    'iep.consultation.active_only',
    'iep.consultation.care_team_only',
    'iep.consultation.in_future',
    'iep.objectives.measures_behaviour',
    'iep.activation.draft_only',
    'iep.activation.incomplete',
    'iep.activation.another_active',
    'iep.guardian_view.active_only',
    'iep.guardian_view.never_shown',
    'iep.guardian_view.cancelled_only',
    'iep.guardian_terms.not_found',
    'iep.team_meeting.not_found',
    'iep.team_meeting.in_future',
    'iep.team_meeting.copy_not_found',
    'iep.team_meeting.file_type',
    'iep.team_meeting.file_too_large',
    'iep.reviews.not_found',
    'iep.reviews.active_only',
    'iep.reviews.in_future',
    'iep.reviews.decision_per_goal',
    'iep.reviews.care_team_only',
    'iep.reviews.file_not_found',
    'iep.reviews.file_type',
    'iep.reviews.file_too_large',
    'iep.end_date.active_only',
    'iep.end_date.too_early',
    'iep.grace_period.over',
    'iep.completion.active_only',
    'iep.completion.waiting',
    'iep.new_draft.draft_exists',
    'iep.new_draft.student_left',
    'iep.new_draft.no_eligible_diagnosis',
    'iep.new_draft.diagnosis_in_use',
    'iep.next_iep.active_only',
    'iep.carry_over.draft_only',
    'iep.carry_over.not_prepared',
    'iep.carry_over.mastered',
    'iep.carry_over.pending',
    'iep.carry_over.replaced',
    'iep.reopening.ended_only',
    'iep.reopening.never_active',
    'iep.deletion.draft_only',
    'iep.deletion.in_use',
  ])('say in both languages what %s means', (code) => {
    const path = code.split('.').slice(1);
    for (const { errors } of [arIep, enIep]) {
      const text = path.reduce<unknown>(
        (at, key) => (at as Record<string, unknown>)?.[key],
        errors,
      );
      expect(text).toEqual(expect.any(String));
    }
  });

  it('are linked from the student file, by the rule of the diagnosis page', () => {
    const links = (appConfig.providers.flat() as { provide?: unknown; useValue?: unknown }[])
      .filter((p) => p.provide === STUDENT_LINKS)
      .flatMap((p) => p.useValue);
    expect(links).toContain(IEP_STUDENT_LINKS[0]);
    expect(IEP_STUDENT_LINKS[0].visible).toBe(DIAGNOSIS_STUDENT_LINKS[0].visible);
    expect([arRoot.studentLinks.iep, enRoot.studentLinks.iep]).toEqual([
      'الخطط التربوية الفردية',
      'IEPs',
    ]);
  });
});
