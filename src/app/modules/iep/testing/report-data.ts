import {
  GuardianReport,
  GuardianReportAbout,
  ProgressReport,
  ReportAbout,
  ReportContent,
  ReportDecisions,
  ReportFileRemoval,
  ReportInformation,
  ReportObjective,
  ReportSession,
  ReportSkill,
  SkillProgress,
} from '../data-access/report-models';
import { KeptRecord } from '../data-access/session-models';
import { mona, sara } from './iep-data';

/** What the specs of the progress reports show. Every name and number is made up. */

export const animals: SkillProgress = {
  word: 'CloseToMastery',
  steps: 4,
  measurementType: 'PercentCorrect',
  direction: 'HigherIsBetter',
  start: { value: 45, date: '2026-03-20' },
  now: { value: 78.26, date: '2026-06-10' },
  target: 80,
  baseline: { value: 35, date: '2026-03-02' },
  points: [
    { value: 45, date: '2026-03-20' },
    { value: 60, date: '2026-04-20' },
    { value: 78.26, date: '2026-06-10' },
  ],
};

const asks: ReportSkill = {
  name: { ar: 'تطلب ما تريد', en: 'Asks for what she wants' },
  status: 'Mastered',
  changes: [{ kind: 'Mastered', date: '2026-05-10', reason: 'Asks at home too' }],
  progress: {
    ...animals,
    word: 'Mastered',
    steps: 5,
    measurementType: 'Rating',
    start: { value: 4, date: null },
    now: { value: 8, date: '2026-05-09' },
    target: 8,
    baseline: { value: 4, date: null },
    points: [{ value: 8, date: '2026-05-09' }],
    followUpCheck: 'Holding',
  },
};
const greets: ReportSkill = {
  ...asks,
  name: { ar: 'تبادر بالتحية', en: 'Greets by herself' },
  changes: undefined,
};
const names: ReportSkill = {
  name: { ar: 'تسمّي الحيوانات', en: 'Names animals' },
  status: 'InProgress',
  comment: 'Name them in the story too',
  // The first one is from before a reason was asked for.
  changes: [
    { kind: 'TargetChanged', date: '2026-04-12', from: 70, to: 75 },
    { kind: 'TargetChanged', date: '2026-05-12', from: 75, to: 80, reason: 'Faster than expected' },
  ],
  progress: animals,
};
const starts: ReportSkill = {
  name: { ar: 'تبدأ المهمة', en: 'Starts a task' },
  status: 'InProgress',
  // Without a baseline there is a word and no bar.
  progress: {
    ...animals,
    word: 'Progressing',
    steps: undefined,
    measurementType: 'Quantity',
    unit: { ar: 'تذكيرات', en: 'reminders' },
    direction: 'LowerIsBetter',
    start: { value: 7, date: '2026-03-20' },
    now: { value: 3, date: '2026-06-10' },
    target: 2,
    baseline: null,
  },
};
const waits: ReportSkill = {
  name: { ar: 'تنتظر دورها', en: 'Waits for her turn' },
  status: 'NotStarted',
};
const writes: ReportSkill = {
  name: { ar: 'تكتب اسمها', en: 'Writes her name' },
  status: 'Stopped',
  changes: [{ kind: 'Stopped', date: '2026-04-26', reason: 'First the skills before writing' }],
};

/** With something in every part. The skills are in the order of the IEP. */
export const reportContent: ReportContent = {
  firstDay: '2026-03-15',
  lastDay: '2026-06-15',
  student: { fullNameAr: 'سارة', fullNameEn: 'Sara', gender: 'Female' },
  headline: { masteredInPeriod: 2, workingOn: 2 },
  message: 'A good term.\nKeep on.',
  skills: [names, asks, waits, starts, writes, greets],
  atHome: [
    {
      skill: { ar: 'تسمّي الحيوانات', en: 'Names animals' },
      instruction: { ar: 'اطلبوا منها تسمية ثلاثة حيوانات', en: 'Ask her for three animals' },
    },
  ],
  sessions: {
    total: 26,
    held: 18,
    notHeld: 5,
    reasons: [
      { reason: 'StudentAbsent', count: 3 },
      { reason: 'StaffAbsent', count: 2 },
    ],
    beingCompleted: 1,
    notRecorded: 2,
  },
};

const onDemand: ReportAbout = { kind: 'OnDemand', term: null, iepReopenedOn: null };
export const firstVersion: GuardianReportAbout = { ...onDemand, updatedOn: null };
export const ofFirstTerm: Pick<ReportAbout, 'kind' | 'term'> = {
  kind: 'Term',
  term: {
    name: { ar: 'الفصل الأول', en: 'First term' },
    academicYear: { ar: '2025/2026', en: '2025/2026' },
  },
};

export const guardianReport: GuardianReport = {
  ...firstVersion,
  newFinalReportComes: false,
  id: 'r1',
  content: reportContent,
  supervisor: { fullName: 'هدى', fullNameEn: 'Huda' },
  publishedAt: '2026-06-16T08:00:00Z',
  discussionId: null,
};

/** The first one has a note of Mona, who is responsible for it. */
const objectives: ReportObjective[] = reportContent.skills!.map((skill, i) => ({
  objectiveId: `o${i + 1}`,
  performance: skill.name,
  status: skill.status,
  comment: skill.comment ?? null,
  note: i ? null : { text: 'She was tired in May', by: mona, at: '2026-06-15T09:00:00Z' },
  canNote: true,
}));

const speech = { id: 'v1', code: 'SPEECH', nameAr: 'النطق', nameEn: 'Speech' };
/** A Complete one, but for what is given. */
const session = (number: number, over: Partial<ReportSession>): ReportSession => ({
  id: `x${number}`,
  service: speech,
  number,
  plannedDate: null,
  heldDate: null,
  status: 'Complete',
  isEnteredLate: false,
  version: 10 + number,
  ...over,
});
const rated = { quantity: null, correct: null, attempts: null, helpGiven: null, note: null };
const recorded = (score: number): KeptRecord => ({
  heldDate: '2026-05-12',
  actualMinutes: 45,
  sessionNote: null,
  internalNote: null,
  results: [
    { objectiveId: 'o1', performance: names.name, unit: null, result: { ...rated, score } },
  ],
});

/** A proposal to remove a file. It is in no other data here. */
export const fileRemoval: ReportFileRemoval = {
  removalId: 'm1',
  session: session(3, { status: 'Incomplete', plannedDate: '2026-05-13' }),
  fileName: 'park.jpg',
  kind: 'Photo',
  by: mona,
  at: '2026-06-14T10:00:00Z',
  reason: 'Another child is in it',
};

/** One objective to confirm and one change of a session. */
export const waiting: ReportDecisions = {
  fileRemovals: [],
  mastery: [{ objectiveId: 'o4', performance: starts.name }],
  sessionChanges: [
    {
      changeId: 'c1',
      session: session(2, { heldDate: '2026-05-12' }),
      by: mona,
      at: '2026-06-14T09:00:00Z',
      reason: 'Typed the wrong number',
      before: recorded(5),
      after: recorded(8),
    },
  ],
  iepVersion: 31,
};

/** A flag, a Draft that the reader may not read, and two sessions that were entered late, one of them with something missing. */
export const information: ReportInformation = {
  flags: [
    { objectiveId: 'o1', performance: names.name, kind: 'NoImprovement', since: '2026-06-10' },
  ],
  sessions: [
    session(5, { status: 'Draft', plannedDate: '2026-06-02' }),
    session(6, { status: 'Incomplete', heldDate: '2026-06-03', isEnteredLate: true }),
    session(7, { heldDate: '2026-06-04', isEnteredLate: true }),
  ],
};

/** As a Supervisor gets it. */
export const draftReport: ProgressReport = {
  ...onDemand,
  id: 'r1',
  iepId: 'i1',
  student: { id: 's1', studentNumber: 'RA-1', fullNameAr: 'سارة', fullNameEn: 'Sara' },
  status: 'Draft',
  content: reportContent,
  objectives,
  fingerprint: 'f1',
  isShownToGuardians: true,
  created: { by: sara, at: '2026-06-15T08:00:00Z' },
  published: null,
  discarded: null,
  withdrawn: null,
  iepReopeningReason: null,
  newFinalReportComes: false,
  dataChanged: false,
  versionNumber: 1,
  versions: [
    { id: 'r1', versionNumber: 1, status: 'Draft', publishedAt: null, iepReopenedOn: null },
  ],
  followsId: null,
  openings: [],
  discussionId: null,
  reportRequestId: null,
  canEdit: true,
  allowsNewVersion: false,
  canMakeNewVersion: false,
  canWithdraw: false,
  canDecide: true,
  decisions: { mastery: [], sessionChanges: [], fileRemovals: [], iepVersion: 31 },
  information: { flags: [], sessions: [] },
  version: 7,
};

/** As Mona gets it: she writes a note on her objective, and nothing else. */
export const draftForMona: ProgressReport = {
  ...draftReport,
  canEdit: false,
  canDecide: false,
  objectives: objectives.map((o, i) => ({ ...o, canNote: i === 0 })),
};

export const publishedReport: ProgressReport = {
  ...draftReport,
  status: 'Published',
  fingerprint: null,
  published: { by: sara, at: '2026-06-16T08:00:00Z' },
  versions: [
    {
      id: 'r1',
      versionNumber: 1,
      status: 'Published',
      publishedAt: '2026-06-16T08:00:00Z',
      iepReopenedOn: null,
    },
  ],
  openings: [
    {
      guardian: { id: 'g1', fullName: 'أحمد', fullNameEn: 'Ahmed' },
      openedAt: '2026-06-17T08:00:00Z',
    },
  ],
  objectives: objectives.map((o) => ({ ...o, canNote: false })),
  canEdit: false,
  canDecide: false,
  allowsNewVersion: true,
  version: 8,
};

/** As a Supervisor gets it. */
export const publishedForSupervisor: ProgressReport = {
  ...publishedReport,
  canMakeNewVersion: true,
  canWithdraw: true,
  canDecide: true,
};

/** The Draft of an updated version of it. */
export const updateDraft: ProgressReport = {
  ...draftReport,
  id: 'r2',
  versionNumber: 2,
  followsId: 'r1',
  versions: [
    { id: 'r2', versionNumber: 2, status: 'Draft', publishedAt: null, iepReopenedOn: null },
    ...publishedReport.versions,
  ],
};
