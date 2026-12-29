import {
  Iep,
  IepEntry,
  IepGoal,
  IepObjective,
  IepPoint,
  IepSettingsValues,
  IepSummary,
  OfferedTemplate,
  SetUpOptions,
} from '../data-access/models';
import {
  IepAccommodation,
  IepAccommodations,
  IepFile,
  IepSessionForm,
  OfferedAccommodation,
  OfferedSessionForm,
} from '../data-access/accommodation-models';
import { IepActivation, IepTeamMeeting } from '../data-access/activation-models';
import { ObjectiveChartData } from '../data-access/progress-models';
import { IepReview } from '../data-access/review-models';
import { IepSection, IepSections } from '../data-access/section-models';
import {
  IepServices,
  IepSessionService,
  IepSupportService,
  OfferedService,
} from '../data-access/service-models';

export const sara = { id: 'u1', fullName: 'سارة', fullNameEn: 'Sara' };
export const mona = { id: 'u2', fullName: 'منى', fullNameEn: 'Mona' };

export const entry = (id: string, nameAr: string, nameEn: string): IepEntry => ({
  id,
  code: id.toUpperCase(),
  nameAr,
  nameEn,
});

export const settings: IepSettingsValues = {
  length: 'Months',
  lengthMonths: 6,
  noticeDays: 14,
  graceDays: 7,
  behaviourPlan: 'Hidden',
  transitionPlan: 'Hidden',
  familyRole: 'Shown',
  consultation: 'Hidden',
  sessionsWithoutImprovement: 4,
  daysWithoutSession: null,
  followUpCheckDays: 28,
  masteryRule: { sessions: 3, consecutive: true },
  guardianSees: ['Progress'],
};

export const point: IepPoint = {
  id: 'p1',
  skillItemId: 'k1',
  nameAr: 'يقرأ كلمة',
  nameEn: 'Reads a word',
  type: 'Rating',
  unit: null,
  target: null,
  direction: null,
  rating: 4,
  value: null,
  isYes: null,
  scoredOn: '2026-03-02',
  isStrength: false,
  priority: 1,
  author: mona,
  waitsFor: null,
};

export const objective: IepObjective = {
  id: 'o1',
  catalogObjectiveId: 'co1',
  status: null,
  isPending: false,
  ownText: null,
  stop: null,
  mastery: null,
  sourceDiagnoses: [],
  performance: { ar: 'يقرأ عشر كلمات', en: 'Reads ten words' },
  condition: { ar: 'من بطاقات', en: 'From cards' },
  criterion: { ar: 'دون مساعدة', en: 'Without help' },
  measurementType: 'Rating',
  unit: null,
  direction: null,
  trials: null,
  minimumAttempts: null,
  baseline: 4,
  baselineOn: '2026-03-02',
  isBaselineCorrected: false,
  target: 10,
  masteryRule: { sessions: 3, consecutive: true },
  priority: 1,
  responsible: mona,
  suggestedStrategy: entry('st1', 'النمذجة', 'Modelling'),
  suggestedFamilyActivity: null,
  points: [point],
  canEdit: true,
  canEditTarget: true,
  canEditWording: false,
  canChangeResponsible: true,
  canCorrectBaseline: true,
  canStop: false,
  canMaster: false,
  canReopen: false,
  canRemove: true,
  canDecide: false,
  progress: null,
  reviewFlags: [],
};

/** One that Mona wrote for the same point, as a Supervisor gets it. */
export const written: IepObjective = {
  ...objective,
  id: 'o9',
  catalogObjectiveId: null,
  isPending: true,
  ownText: {
    state: 'Waiting',
    author: mona,
    sentAt: '2026-03-12T08:00:00Z',
    rejectReason: null,
    rejectCode: null,
    decidedBy: null,
    decidedAt: null,
  },
  performance: { ar: null, en: 'Reads the names of friends' },
  suggestedStrategy: null,
  canEditWording: true,
  canDecide: true,
};

const early = { ...entry('r1', 'الطفولة المبكرة', 'Early years'), startMonths: 36, endMonths: 72 };
const primary = {
  ...entry('r2', 'المرحلة الابتدائية', 'Primary'),
  startMonths: 72,
  endMonths: 144,
};
export const standard = entry('t0', 'القالب القياسي', 'Standard template');
export const earlyTemplate = entry('t1', 'قالب الطفولة المبكرة', 'Early years template');
export const primaryTemplate = entry('t2', 'قالب الابتدائية', 'Primary template');

/** Speech therapy that Mona gives, on a Draft: its days are those of the IEP. */
export const speech: IepSessionService = {
  id: 'v1',
  service: entry('sp', 'علاج النطق', 'Speech therapy'),
  provider: mona,
  sessionsPerWeek: 2,
  sessionMinutes: 45,
  mode: 'Individual',
  offeredMode: 'Both',
  startDate: null,
  endDate: null,
  totalSessions: null,
  isTotalByHand: false,
  extraSessions: 0,
  hasEnded: false,
};

export const social: IepSupportService = {
  id: 'w1',
  service: entry('so', 'دعم اجتماعي', 'Social support'),
  goal: 'Joins in play',
  activities: 'A meeting every week',
  startDate: null,
  endDate: null,
  responsible: sara,
  outsideCentre: null,
  hasEnded: false,
  suggestion: null,
};

/** One that Mona suggested, and that waits for a Supervisor. */
export const suggested: IepSupportService = {
  ...social,
  id: 'w9',
  service: entry('ps', 'دعم نفسي', 'Psychological support'),
  suggestion: {
    id: 'z1',
    status: 'Waiting',
    suggestedBy: mona,
    suggestedAt: '2026-03-12T08:00:00Z',
    decidedBy: null,
    decidedAt: null,
    reason: null,
    rejectCode: null,
  },
};

export const offeredService = (
  id: string,
  nameEn: string,
  extra: Partial<OfferedService> = {},
): OfferedService => ({
  ...entry(id, `${nameEn} ar`, nameEn),
  mode: 'Both',
  sessionMinutes: 45,
  sessionsPerWeek: 2,
  isLinked: false,
  ageRanges: [],
  ...extra,
});

/** As a Supervisor gets them on a new Draft. */
export const noServices: IepServices = {
  sessionServices: [],
  supportServices: [],
  suggestedSupportServices: [],
  responsibleWithoutService: [],
  medicalSupport: { staffNote: null, medications: { text: null } },
  canSuggest: true,
  canRemove: true,
};

/** Longer time in tests, in all subjects. */
export const longerTime: IepAccommodation = {
  id: 'a1',
  accommodation: entry('lt', 'وقت أطول', 'Longer time'),
  type: 'Tests',
  forAllSubjects: true,
  subjects: [],
  note: null,
  suggestion: null,
};

/** One that Mona suggested for one subject, and that waits for a Supervisor. */
export const suggestedAccommodation: IepAccommodation = {
  id: 'a9',
  accommodation: entry('fs', 'مقعد أمامي', 'Front seat'),
  type: 'ClassroomEnvironment',
  forAllSubjects: false,
  subjects: [entry('sm', 'رياضيات', 'Math')],
  note: 'Near the board',
  suggestion: { ...suggested.suggestion!, id: 'z2' },
};

export const offeredAccommodation = (
  id: string,
  nameEn: string,
  extra: Partial<OfferedAccommodation> = {},
): OfferedAccommodation => ({
  ...entry(id, `${nameEn} ar`, nameEn),
  type: 'Tests',
  isLinked: false,
  ageRanges: [],
  ...extra,
});

/** As a Supervisor gets them on a new Draft. */
export const noAccommodations: IepAccommodations = { items: [], suggested: [], canSuggest: true };

/** One that the system attached. */
export const speechForm: IepSessionForm = {
  id: 'f1',
  sessionForm: entry('sf', 'نموذج النطق', 'Speech form'),
  addedBy: null,
  addedAt: '2026-03-10T08:00:00Z',
};

export const offeredForm = (
  id: string,
  nameEn: string,
  extra: Partial<OfferedSessionForm> = {},
): OfferedSessionForm => ({
  ...entry(id, `${nameEn} ar`, nameEn),
  discipline: null,
  isLinked: false,
  ageRanges: [],
  ...extra,
});

export const timetable: IepFile = {
  id: 'c2',
  fileName: 'class.pdf',
  contentType: 'application/pdf',
  sizeBytes: 1200,
  attachedBy: sara,
  attachedAt: '2026-03-12T08:00:00Z',
  replacedAt: null,
};

/** The team met, and the signed copy is attached. */
export const teamMeeting: IepTeamMeeting = {
  heldOn: '2026-03-09',
  attendees: 'Sara, Mona and the mother',
  recordedBy: sara,
  recordedAt: '2026-03-12T08:00:00Z',
  signedCopy: { ...timetable, id: 'm2', fileName: 'signed.pdf' },
  earlierCopies: [],
};

/** Of the two goals of `draft`, as a Supervisor gets it. Mona, of the care team, added her view. */
export const review: IepReview = {
  id: 'r1',
  reviewedOn: '2026-04-20',
  decisions: [
    {
      goal: {
        id: 'g1',
        domain: entry('acd', 'الأكاديمي', 'Academic'),
        subject: entry('ar', 'لغتي', 'Arabic language'),
      },
      decision: 'Continue',
    },
    {
      goal: { id: 'g2', domain: entry('com', 'التواصل', 'Communication'), subject: null },
      decision: 'Stop',
    },
  ],
  recommendations: 'More reading at home',
  recordedBy: sara,
  recordedAt: '2026-04-20T08:00:00Z',
  correctedBy: null,
  correctedAt: null,
  file: null,
  earlierFiles: [],
  views: [
    {
      author: mona,
      text: 'She asks for help now',
      writtenAt: '2026-04-21T08:00:00Z',
      changedAt: null,
      canEdit: false,
    },
  ],
  canChange: true,
  canAddView: false,
};

/** A Draft that can be activated: six months from the day, or to the end of a term. */
export const ready: IepActivation = {
  startDate: '2026-03-12',
  endDate: '2026-09-11',
  termEnds: [
    { termId: 'q2', nameAr: 'الفصل الثاني', nameEn: 'Second term', endDate: '2026-04-30' },
    { termId: 'q3', nameAr: 'الفصل الثالث', nameEn: 'Third term', endDate: '2026-06-25' },
  ],
  missing: [],
  warnings: [],
  activeIepId: null,
  guardianSees: ['Services', 'Progress'],
  ends: null,
};

/** An optional section that nobody added, as a Supervisor gets it. */
export const hiddenSection: IepSection = {
  state: 'Hidden',
  isShown: false,
  isAdded: false,
  hasEntry: false,
  canAdd: true,
  canRemove: false,
};
/** One that a Supervisor added and nobody wrote in. */
export const addedSection: IepSection = {
  ...hiddenSection,
  isShown: true,
  isAdded: true,
  canAdd: false,
  canRemove: true,
};
export const noSections: IepSections = {
  behaviourPlan: { section: hiddenSection, entries: [] },
  transitionPlan: { section: hiddenSection, type: null, expectedDate: null, actions: [] },
  familyRole: {
    section: hiddenSection,
    practices: [],
    contactHow: null,
    contactHowOften: null,
    guidance: null,
  },
  consultation: { section: hiddenSection, entries: [], canAddEntry: false },
};

/** A new Draft as a Supervisor gets it: nobody pressed start yet. */
export const draft: Iep = {
  id: 'i1',
  student: { id: 's1', studentNumber: 'RA-1', fullNameAr: 'ريم', fullNameEn: 'Reem' },
  status: 'Draft',
  educationalDiagnosisId: 'e1',
  createdAt: '2026-03-10T08:00:00Z',
  activateBy: '2026-03-24',
  startDate: null,
  endDate: null,
  ageInMonths: 50,
  ageRange: { ...early, isChosen: false },
  template: earlyTemplate,
  setUpAt: null,
  settings: { ...settings, changedByHand: [] },
  academicServices: [
    {
      id: 'g1',
      domain: entry('acd', 'الأكاديمي', 'Academic'),
      subject: entry('ar', 'لغتي', 'Arabic language'),
      objectives: [objective],
      pointsWithoutObjective: [],
      progress: null,
      isMastered: false,
    },
  ],
  skillServices: [
    {
      id: 'g2',
      domain: entry('com', 'التواصل', 'Communication'),
      subject: null,
      objectives: [],
      pointsWithoutObjective: [
        {
          ...point,
          id: 'p2',
          nameAr: 'يطلب ما يريد',
          nameEn: 'Asks for things',
          isStrength: true,
          waitsFor: 'Pick',
        },
      ],
      progress: null,
      isMastered: false,
    },
  ],
  services: noServices,
  accommodations: noAccommodations,
  placement: null,
  sessionForms: [],
  classTimetable: null,
  earlierClassTimetables: [],
  sections: noSections,
  teamMeeting: null,
  reviews: { items: [], canRecord: false },
  guardianView: null,
  presentLevel: [
    {
      id: 'l1',
      domain: entry('com', 'التواصل', 'Communication'),
      strengths: { ar: 'يتواصل بالنظر', en: 'Makes eye contact' },
      needs: { ar: 'يحتاج إلى مفردات', en: 'Needs more words' },
    },
  ],
  familyPriorities: 'أن تطلب الماء',
  studentViews: null,
  careTeam: [{ user: mona, hasAccess: true, isOutsideSpecialization: false, responsibleFor: 1 }],
  requiredSpecializations: [],
  canEdit: true,
  canSwitchTemplate: true,
  canActivate: true,
  canAddObjective: true,
  ending: null,
  ended: null,
  canChangeEndDate: false,
  canComplete: false,
  canCancel: true,
  canPrint: true,
  canStartReDiagnosis: false,
  preparedFrom: null,
  carriedOver: null,
  canPrepareNext: false,
  canReopen: false,
  canDelete: false,
  progress: null,
  version: 5,
};

/** The same Draft after a Supervisor pressed start. */
export const started: Iep = { ...draft, setUpAt: '2026-03-11T08:00:00Z', version: 6 };

/** After its activation. */
export const activated: Iep = {
  ...started,
  status: 'Active',
  startDate: '2026-03-12',
  endDate: '2026-06-25',
  services: { ...noServices, canRemove: false },
  guardianView: {
    parts: ['Services', 'Progress'],
    confirmedBy: sara,
    confirmedAt: '2026-03-12T08:00:00Z',
    canChange: true,
    isCancelledShown: null,
  },
  reviews: { items: [], canRecord: true },
  canSwitchTemplate: false,
  canActivate: false,
  canChangeEndDate: true,
  canComplete: true,
  version: 7,
};

/** The objective after two sessions that count, the last of them on 9 April. */
export const worked: IepObjective = {
  ...objective,
  status: 'InProgress',
  canRemove: false,
  canStop: true,
  canMaster: true,
  progress: {
    percent: 58.3,
    basedOn: 2,
    latest: { value: 8, date: '2026-04-09' },
    hasResults: true,
  },
};
/** The same after Sara confirmed it on 10 April, with a follow-up check four weeks later. */
export const mastered: IepObjective = {
  ...worked,
  status: 'Mastered',
  mastery: {
    by: sara,
    at: '2026-04-10T08:00:00Z',
    reason: null,
    followUpCheck: {
      checkOn: '2026-05-08',
      isDue: false,
      result: null,
      isBelowMinimum: false,
      isHolding: null,
    },
  },
  canEdit: false,
  canChangeResponsible: false,
  canCorrectBaseline: false,
  canStop: false,
  canMaster: false,
  canReopen: true,
  progress: { ...worked.progress!, percent: null, basedOn: 0 },
};
/** The Active IEP with these objectives under its subject. */
export const inProgress = (...objectives: IepObjective[]): Iep => ({
  ...activated,
  academicServices: [
    {
      ...activated.academicServices[0],
      objectives,
      progress: { percent: 58.3, mastered: 1, of: 2 },
    },
  ],
  progress: { percent: 41.7, mastered: 3, of: 5 },
});
/** What its chart is drawn from: two sessions of one day, one of them below the minimum of attempts. */
export const chartOfWorked: ObjectiveChartData = {
  objectiveId: 'o1',
  measurementType: 'Rating',
  unit: null,
  direction: 'HigherIsBetter',
  baseline: 4,
  target: 10,
  points: [
    { sessionId: 'x1', heldDate: '2026-04-02', value: 5, belowMinimum: false },
    { sessionId: 'x2', heldDate: '2026-04-09', value: 6, belowMinimum: true },
    { sessionId: 'x3', heldDate: '2026-04-09', value: 8, belowMinimum: false },
  ],
  followUpChecks: [],
  changes: [
    { date: '2026-04-05', what: 'Target', value: 10, masteryRule: null },
    {
      date: '2026-04-05',
      what: 'MasteryRule',
      value: null,
      masteryRule: { sessions: 2, consecutive: false },
    },
    { date: '2026-04-08', what: 'Baseline', value: 4, masteryRule: null },
  ],
};

export const template = (of: IepEntry, extra: Partial<OfferedTemplate> = {}): OfferedTemplate => ({
  ...of,
  isStandard: false,
  whenToUse: null,
  ageRanges: [],
  fitsAgeRange: true,
  settings,
  ...extra,
});

export const options: SetUpOptions = {
  ageRanges: [
    { ...early, holdsAge: true },
    { ...primary, holdsAge: false },
  ],
  templates: [
    template(standard, { isStandard: true }),
    template(earlyTemplate, {
      ageRanges: [early],
      whenToUse: { ar: 'لمعظم الأطفال قبل المدرسة', en: 'For most children before school' },
    }),
    template(primaryTemplate, { ageRanges: [primary], fitsAgeRange: false }),
  ],
  ageRangeTemplateId: 't1',
};

/** The Draft after another Age range was chosen, and what is offered for it. */
export const inPrimary: Iep = { ...draft, ageRange: { ...primary, isChosen: true }, version: 6 };
export const primaryOptions: SetUpOptions = {
  ...options,
  templates: [
    template(standard, { isStandard: true }),
    template(earlyTemplate, { ageRanges: [early], fitsAgeRange: false }),
    template(primaryTemplate, { ageRanges: [early, primary] }),
  ],
  ageRangeTemplateId: 't2',
};

export const summary: IepSummary = {
  id: draft.id,
  status: draft.status,
  createdAt: draft.createdAt,
  activateBy: draft.activateBy,
  startDate: null,
  endDate: null,
  ageRange: draft.ageRange,
  template: draft.template,
  canMakeNewDraft: false,
  preparedFromId: null,
  canPrepareNext: false,
  canReopen: false,
  canDelete: false,
};

/** The same IEP for someone who may only read it. */
export const readOnly = (iep: Iep): Iep => {
  const goals = (list: IepGoal[]) =>
    list.map((g) => ({
      ...g,
      objectives: g.objectives.map((o) => ({
        ...o,
        canEdit: false,
        canEditTarget: false,
        canEditWording: false,
        canChangeResponsible: false,
        canCorrectBaseline: false,
        canStop: false,
        canMaster: false,
        canReopen: false,
        canRemove: false,
        canDecide: false,
      })),
    }));
  const closed = <T extends { section: IepSection }>(part: T): T => ({
    ...part,
    section: { ...part.section, canAdd: false, canRemove: false },
  });
  const { behaviourPlan, transitionPlan, familyRole, consultation } = iep.sections;
  return {
    ...iep,
    academicServices: goals(iep.academicServices),
    skillServices: goals(iep.skillServices),
    services: { ...iep.services, canSuggest: false, canRemove: false },
    accommodations: { ...iep.accommodations, canSuggest: false },
    earlierClassTimetables: null,
    sections: {
      behaviourPlan: closed(behaviourPlan),
      transitionPlan: closed(transitionPlan),
      familyRole: closed(familyRole),
      consultation: {
        ...closed(consultation),
        entries: consultation.entries.map((e) => ({ ...e, canEdit: false })),
        canAddEntry: false,
      },
    },
    canEdit: false,
    canSwitchTemplate: false,
    canActivate: false,
    teamMeeting: iep.teamMeeting && { ...iep.teamMeeting, earlierCopies: null },
    reviews: {
      items: iep.reviews.items.map((r) => ({
        ...r,
        earlierFiles: null,
        views: r.views.map((v) => ({ ...v, canEdit: false })),
        canChange: false,
        canAddView: false,
      })),
      canRecord: false,
    },
    guardianView: iep.guardianView && { ...iep.guardianView, canChange: false },
    canAddObjective: false,
    canChangeEndDate: false,
    canComplete: false,
    canCancel: false,
    canPrint: false,
    canStartReDiagnosis: false,
    carriedOver: null,
    canPrepareNext: false,
    canReopen: false,
    canDelete: false,
  };
};

/** After a Supervisor completed it, as a Supervisor reads it: nothing in it can be changed but what the guardian sees. */
export const completed: Iep = {
  ...readOnly(activated),
  status: 'Completed',
  ended: { how: 'ByHand', at: '2026-06-01T08:00:00Z', by: sara, reason: null },
  earlierClassTimetables: [],
  guardianView: activated.guardianView,
  canPrint: true,
  version: 8,
};
