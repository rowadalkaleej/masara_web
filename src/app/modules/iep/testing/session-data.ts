import { Iep, IepStudent, Page } from '../data-access/models';
import { NO_RESULT, hasResult, percentOf } from '../data-access/session-values';
import {
  IepServiceSessions,
  IepSession,
  IepSessionRecord,
  IepSessionWeek,
  MyStudentSessions,
  SessionChange,
  SessionObjective,
  SessionRecordValues,
} from '../data-access/session-models';
import {
  SessionFile,
  SessionFileRemoval,
  SessionQuestion,
} from '../data-access/session-file-models';
import { MyToday, TodayRow, TodaySession } from '../data-access/today-models';
import { activated, draft, mona, sara, speech } from './iep-data';

/** Speech therapy with 24 sessions, on an Active IEP from 12 March to 25 June 2026 with 7 days of grace. */
export const withSessions: Iep = {
  ...activated,
  services: {
    ...activated.services,
    sessionServices: [{ ...speech, totalSessions: 24 }],
  },
};

export const session = (number: number, extra: Partial<IepSession> = {}): IepSession => ({
  id: `x${number}`,
  sessionServiceId: speech.id,
  service: speech.service,
  number,
  total: 24,
  provider: mona,
  substitute: null,
  minutes: 45,
  plannedDate: null,
  heldDate: null,
  status: 'Planned',
  priority: 'Normal',
  notHeld: null,
  isEnteredLate: false,
  needsRecording: false,
  isUnfinished: false,
  hasWaitingChange: false,
  isHiddenFromGuardian: false,
  isReadByGuardian: false,
  isMine: false,
  canStart: false,
  canEnterAsHeld: false,
  canRecord: false,
  canMarkNotHeld: false,
  canSetBack: false,
  canSetSubstitute: false,
  canChange: false,
  canPropose: false,
  canDecide: false,
  canSetGuardianView: false,
  version: number,
  ...extra,
});

export const counts: IepServiceSessions = {
  id: speech.id,
  service: speech.service,
  provider: mona,
  total: 24,
  sessions: 24,
  withDay: 1,
  withoutDay: 23,
  held: 0,
  hasEnded: false,
};

const day = (date: string, sessions: IepSession[] = []) => ({
  date,
  isSchoolDay: true,
  dayOffNameAr: null,
  dayOffNameEn: null,
  sessions,
});

/** From Sunday 5 April 2026, with session 1 on Monday and a day off on Wednesday, as a Supervisor gets it. */
export const week: IepSessionWeek = {
  startDate: '2026-04-05',
  endDate: '2026-04-09',
  days: [
    day('2026-04-05'),
    day('2026-04-06', [session(1, { plannedDate: '2026-04-06' })]),
    day('2026-04-07'),
    { ...day('2026-04-08'), dayOffNameAr: 'يوم التأسيس', dayOffNameEn: 'Founding day' },
    day('2026-04-09'),
  ],
  services: [counts],
  waitingChanges: [],
  canSetDays: true,
};

/** The week that begins on this Sunday, without a session. */
export const emptyWeek = (startDate: string): IepSessionWeek => {
  const days = Array.from({ length: 5 }, (_, i) => {
    const date = new Date(`${startDate}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + i);
    return day(date.toISOString().slice(0, 10));
  });
  return { ...week, startDate, endDate: days[4].date, days };
};

export const pageOf = <T>(items: T[], totalCount = items.length): Page<T> => ({
  items,
  page: 1,
  pageSize: 20,
  totalCount,
});

const student: IepStudent = draft.student;
/** One session comes, and one was planned for a day that has passed. */
export const mine: MyStudentSessions = {
  student,
  iepId: 'i1',
  sessions: 24,
  withoutDay: 20,
  withDay: 4,
  next: [
    session(3, { plannedDate: '2026-04-09', isMine: true }),
    session(2, { plannedDate: '2026-04-01', isMine: true }),
  ],
  nextWithoutDay: [],
};

/** The day of who holds no sessions. */
export const noDay: MyToday = {
  today: null,
  left: 0,
  rows: [],
  running: [],
  leftOpen: [],
  done: [],
};
/** A session of a student with this name in the Today list, planned for today, which is Tuesday 7 April 2026, and with everything it can become. */
export const ofToday = (
  number: number,
  name: string,
  extra: Partial<IepSession> = {},
  rest: Partial<TodaySession> = {},
): TodaySession => ({
  student: { ...student, fullNameEn: name },
  session: session(number, {
    ...{ plannedDate: '2026-04-07', isMine: true },
    ...{ canStart: true, canEnterAsHeld: true, canMarkNotHeld: true },
    ...extra,
  }),
  room: { id: 'r1', name: 'Blue' },
  blockedBy: [],
  ...rest,
});
/** These sessions as one group. */
export const groupOf = (
  groupId: string | null,
  sessions: TodaySession[],
  rest: Partial<TodayRow> = {},
): TodayRow => ({
  groupId,
  room: sessions[0].room,
  canStart: sessions.every((one) => one.session.canStart),
  blockedBy: [...new Set(sessions.flatMap((one) => one.blockedBy))],
  sessions,
  ...rest,
});
/** A session by itself is a row by itself. */
export const dayWith = (
  rows: (TodayRow | TodaySession)[],
  rest: Partial<MyToday> = {},
): MyToday => ({
  ...noDay,
  today: '2026-04-07',
  left: rows.length,
  rows: rows.map((row) => ('sessions' in row ? row : groupOf(null, [row]))),
  ...rest,
});

const onBoard = (
  objectiveId: string,
  en: string,
  extra: Partial<SessionObjective>,
): SessionObjective => ({
  objectiveId,
  performance: { ar: null, en },
  condition: { ar: null, en: 'From cards' },
  criterion: { ar: null, en: 'Without help' },
  measurementType: 'Rating',
  unit: null,
  target: 10,
  trials: null,
  status: 'NotStarted',
  responsible: sara,
  result: null,
  canRecord: true,
  notRecordedBecause: null,
  isFollowUpCheck: false,
  ...extra,
});
/** One of each measurement type. */
export const asks = onBoard('o1', 'Asks with two words', {});
export const greets = onBoard('o2', 'Greets by itself', {
  measurementType: 'Quantity',
  unit: { ar: 'مرات', en: 'times' },
  target: 5,
});
export const names = onBoard('o3', 'Names animals', {
  measurementType: 'PercentCorrect',
  target: 80,
});

/** Session 3 of Speech therapy, planned for Monday 6 April 2026, as Sara records it: a Draft that runs and has no result. */
export const recording: IepSessionRecord = {
  ...session(3, {
    provider: sara,
    plannedDate: '2026-04-06',
    heldDate: '2026-04-06',
    status: 'Draft',
    isMine: true,
    canRecord: true,
    version: 10,
  }),
  student,
  iep: { id: 'i1', status: 'Active', startDate: '2026-03-12', endDate: '2026-06-25' },
  isContentHidden: false,
  runningSince: '2026-04-07T07:30:00Z',
  isLeftOpenTooLong: false,
  actualMinutes: 45,
  sessionNote: null,
  internalNote: null,
  recordedBy: sara,
  signedBy: null,
  signedAt: null,
  completedBy: null,
  completedAt: null,
  board: [asks, greets, names],
  changes: [],
  questions: [],
  requiredFiles: [],
  files: [],
  fileRemovals: [],
  areFilesOfGroup: false,
  canAddFile: false,
  canRequireFile: false,
};
export const planned: IepSessionRecord = {
  ...recording,
  status: 'Planned',
  heldDate: null,
  runningSince: null,
  actualMinutes: null,
  recordedBy: null,
  canStart: true,
  canRecord: false,
  board: recording.board.map((o) => ({ ...o, canRecord: false })),
  version: 9,
};
const NONE = { ...NO_RESULT, percentage: null };
/** Session 3, held and signed by Sara on Tuesday 7 April 2026: 7 out of 10, and nothing for the other two. */
export const complete: IepSessionRecord = {
  ...recording,
  status: 'Complete',
  heldDate: '2026-04-06',
  runningSince: null,
  canRecord: false,
  sessionNote: 'Went well',
  signedBy: sara,
  signedAt: '2026-04-07T07:00:00Z',
  // For who only reads it: what has no result is not there.
  board: [{ ...asks, canRecord: false, result: { ...NONE, score: 7 } }],
  version: 20,
};
/** The same for who can change it or propose a change: with the objectives that have no result yet. */
export const changeable: IepSessionRecord = {
  ...complete,
  board: [{ ...complete.board[0], canRecord: true }, greets, names],
};
const question = (id: string, en: string, extra: Partial<SessionQuestion>): SessionQuestion => ({
  id,
  text: { ar: null, en },
  timing: 'BeforeSession',
  isRequired: true,
  answer: null,
  isMissing: extra.isRequired !== false,
  ...extra,
});
/** What a session form asks: one required question and one other for each time. */
export const slept = question('q1', 'Slept well?', {});
export const brought = question('q2', 'What did the child bring?', { isRequired: false });
export const mood = question('q3', 'How was the mood?', { timing: 'DuringOrAfterSession' });
export const other = question('q4', 'Anything else?', {
  timing: 'DuringOrAfterSession',
  isRequired: false,
});

export const sessionFile = (id: string, extra: Partial<SessionFile> = {}): SessionFile => ({
  id,
  kind: 'Photo',
  fileName: `${id}.png`,
  contentType: 'image/png',
  sizeBytes: 2048,
  addedBy: sara,
  addedAt: '2026-04-07T07:40:00Z',
  isAddedAfterSigning: false,
  isShownToGuardian: false,
  canRemove: false,
  removalNeeds: null,
  canShow: false,
  ...extra,
});
/** Sara proposes to remove the file f1. */
export const removal: SessionFileRemoval = {
  id: 'm1',
  fileId: 'f1',
  fileName: null,
  kind: 'Photo',
  status: 'Waiting',
  by: sara,
  at: '2026-04-07T08:00:00Z',
  reason: 'The wrong child is in it',
  decidedBy: null,
  decidedAt: null,
  rejectReason: null,
  rejectCode: null,
  canDecide: false,
};

/** The IEP of these sessions, with its care team. */
export const iepOfSession: Iep = {
  ...withSessions,
  careTeam: [
    { ...withSessions.careTeam[0], user: sara, hasAccess: true },
    { ...withSessions.careTeam[0], user: mona, hasAccess: true },
  ],
};
/** Sara proposes 8 out of 10 in place of 7, because she typed it wrong. */
export const proposed: SessionChange = {
  id: 'c1',
  status: 'Waiting',
  by: sara,
  at: '2026-04-07T08:00:00Z',
  reason: 'Typed it wrong',
  before: kept(7),
  after: kept(8),
  decidedBy: null,
  decidedAt: null,
  rejectReason: null,
  rejectCode: null,
};
function kept(score: number): SessionChange['before'] {
  const { performance, unit } = asks;
  return {
    heldDate: '2026-04-06',
    actualMinutes: 45,
    sessionNote: 'Went well',
    internalNote: null,
    results: [{ objectiveId: 'o1', performance, unit, result: { ...NO_RESULT, score } }],
  };
}

/** The next version of a session, after somebody sent this record. A result or an answer that was left out stays. */
export function withRecord(
  before: IepSessionRecord,
  { results, answers, ...details }: SessionRecordValues,
  extra: Partial<IepSessionRecord> = {},
): IepSessionRecord {
  return {
    ...before,
    ...details,
    version: before.version + 1,
    questions: before.questions.map((q) => {
      const sent = answers?.find((a) => a.questionId === q.id);
      const answer = sent ? sent.answer : q.answer;
      return { ...q, answer, isMissing: q.isRequired && !answer };
    }),
    board: before.board.map((o) => {
      const sent = results.find((r) => r.objectiveId === o.objectiveId);
      if (!sent) return o;
      const { score, quantity, correct, attempts, helpGiven, note } = sent;
      const value = { ...NO_RESULT, score, quantity, correct, attempts, helpGiven, note };
      return {
        ...o,
        result: hasResult(value) ? { ...value, percentage: percentOf(value) } : null,
      };
    }),
    ...extra,
  };
}
