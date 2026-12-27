import type {
  IepEntry,
  IepPerson,
  IepStatus,
  IepStudent,
  IepText,
  MeasurementType,
} from './models';

/**
 * DTOs of the sessions of an IEP (`IepSessionMessages.cs` and `IepSessionRecordMessages.cs` of the API). A session has a day at
 * most, and never a clock time.
 */

export type SessionStatus = 'Planned' | 'Draft' | 'Incomplete' | 'Complete' | 'NotHeld';

export interface IepSession {
  id: string;
  /** The session service on the IEP. */
  sessionServiceId: string;
  service: IepEntry;
  /** Its place in the service: the 3 of "Session 3 of 24". */
  number: number;
  /** The total sessions of the service: the 24. */
  total: number | null;
  provider: IepPerson;
  minutes: number;
  /** Null while it has no day. */
  plannedDate: string | null;
  /** The day it really took place. Null while nobody said it, and of a Draft that the caller may not read. */
  heldDate: string | null;
  status: SessionStatus;
  priority: 'High' | 'Normal' | 'Low';
  /** The caller is its provider. */
  isMine: boolean;
  canStart: boolean;
  canRecord: boolean;
  /** Of the session alone. That of the IEP does not move with it. */
  version: number;
}

export interface IepSessionDay {
  date: string;
  /** Whether the branch has school on this day of the week, also when it is a day off. */
  isSchoolDay: boolean;
  dayOffName: string | null;
  sessions: IepSession[];
}

/**
 * How many sessions a session service has. The API says `canAddSession` too. It is left out: the button is on the service, which has
 * all of that rule in the IEP itself and does not wait for this answer.
 */
export interface IepServiceSessions {
  /** The session service on the IEP. */
  id: string;
  service: IepEntry;
  provider: IepPerson;
  total: number | null;
  sessions: number;
  withDay: number;
  withoutDay: number;
  hasEnded: boolean;
}

/** One school week. */
export interface IepSessionWeek {
  /** Its first school day in the branch, and its last. Null for an IEP that was never activated. */
  startDate: string | null;
  endDate: string | null;
  days: IepSessionDay[];
  services: IepServiceSessions[];
  canSetDays: boolean;
}

/** A session stands in the week, or in the list of those without a day. */
export type SessionPlace = 'week' | 'list';

/** Why the day of a session was not saved. */
export interface DayRefusal {
  session: IepSession;
  /** Where it stood when its day was sent. */
  place: SessionPlace;
  key: string;
  /** What the API says beside the code. */
  args?: Record<string, unknown>;
  /** The session cannot have this day. It is said at the field while that is there. */
  isOfTheDay: boolean;
}

/** The caller's sessions with one student. */
export interface MyStudentSessions {
  student: IepStudent;
  iepId: string;
  sessions: number;
  withoutDay: number;
  /** Of the Planned ones, like `withoutDay`. */
  withDay: number;
  /** The first of these: from today on by day, and then the earlier ones. */
  next: IepSession[];
  /** Of each service the first Planned one without a day. */
  nextWithoutDay: IepSession[];
}

/** What a session needs before it is Complete. `Result`: no objective has one. */
export type SessionGap = 'Result' | 'HeldDate' | 'ActualMinutes';

export const HELP_GIVEN = [
  'NoHelp',
  'Gestural',
  'Verbal',
  'Visual',
  'Modelling',
  'Physical',
] as const;
export type HelpGiven = (typeof HELP_GIVEN)[number];

/** The result of an objective: a score, a quantity, or correct answers and attempts, by its measurement type. */
export interface ResultValues {
  score: number | null;
  quantity: number | null;
  correct: number | null;
  attempts: number | null;
  /** Never of a rating, whose score says it. */
  helpGiven: HelpGiven | null;
  note: string | null;
}

/** An objective on the board of a session. */
export interface SessionObjective {
  objectiveId: string;
  performance: IepText;
  condition: IepText;
  criterion: IepText;
  measurementType: MeasurementType;
  /** Only of a quantity. */
  unit: IepText | null;
  target: number | null;
  /** Only of a percent: how many are planned for a session. */
  trials: number | null;
  status: 'NotStarted' | 'Mastered' | 'Stopped';
  responsible: IepPerson | null;
  /** Null when it was not worked on. */
  result: ResultValues | null;
  canRecord: boolean;
  /** Null when only the session is in the way. */
  notRecordedBecause: 'NotYours' | 'Mastered' | 'Stopped' | 'NoResponsible' | null;
}

/** A session with what is recorded in it. */
export interface IepSessionRecord extends IepSession {
  student: IepStudent;
  iep: { id: string; status: IepStatus; startDate: string | null; endDate: string | null };
  /** It is a Draft that the caller may not read. Then nothing says what is recorded. */
  isContentHidden: boolean;
  /** Null when it does not run. */
  runningSince: string | null;
  actualMinutes: number | null;
  sessionNote: string | null;
  internalNote: string | null;
  /** Who changed the record last. */
  recordedBy: IepPerson | null;
  signedBy: IepPerson | null;
  signedAt: string | null;
  /** Null when the signature itself made it Complete. */
  completedBy: IepPerson | null;
  completedAt: string | null;
  board: SessionObjective[];
}

/** The whole record of a session, as it is sent. */
export interface SessionRecordValues {
  heldDate: string | null;
  actualMinutes: number | null;
  sessionNote: string | null;
  internalNote: string | null;
  results: (ResultValues & { objectiveId: string })[];
}

/** A Draft or an Incomplete session of the caller. */
export interface SessionNeedingAction {
  student: IepStudent;
  session: IepSession;
  runningSince: string | null;
  /** Null of a Draft. */
  missing: SessionGap[] | null;
}
