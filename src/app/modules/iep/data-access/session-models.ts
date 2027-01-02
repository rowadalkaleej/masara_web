import type { RejectCode } from './ending-models';
import type {
  IepEntry,
  IepPerson,
  IepStatus,
  IepStudent,
  IepText,
  MeasurementType,
  ObjectiveStatus,
} from './models';
import type {
  RequiredSessionFile,
  SessionFile,
  SessionFileRemoval,
  SessionQuestion,
} from './session-file-models';

/**
 * DTOs of the sessions of an IEP (`IepSessionMessages.cs`, `IepSessionRecordMessages.cs` and `IepSessionChangeMessages.cs` of the
 * API). A session has a day at most, and never a clock time.
 */

export type SessionStatus = 'Planned' | 'Draft' | 'Incomplete' | 'Complete' | 'NotHeld';

/** Why a session was not held, as a person says it. */
export const NOT_HELD_REASONS = ['StudentAbsent', 'StaffAbsent', 'SchoolClosed', 'Other'] as const;
export type NotHeldReason = (typeof NOT_HELD_REASONS)[number];

export interface SessionNotHeld {
  /** `IepEnded`: the IEP ended while it was Planned. */
  reason: NotHeldReason | 'IepEnded';
  /** Only of `Other`. */
  text: string | null;
  /** Null of `IepEnded`. */
  by: IepPerson | null;
  at: string;
}

export interface IepSession {
  id: string;
  /** The session service on the IEP. */
  sessionServiceId: string;
  service: IepEntry;
  /** Its place in the service: the 3 of "Session 3 of 24". */
  number: number;
  /** The total sessions of the service: the 24. */
  total: number | null;
  /** Whose session it is, also while a substitute holds it. */
  provider: IepPerson;
  /** Who holds it in place of the provider. */
  substitute: IepPerson | null;
  minutes: number;
  /** Null while it has no day. */
  plannedDate: string | null;
  /** The day it really took place. Null while nobody said it, and of a Draft that the caller may not read. */
  heldDate: string | null;
  status: SessionStatus;
  priority: 'High' | 'Normal' | 'Low';
  /** Only of one that is `NotHeld`. */
  notHeld: SessionNotHeld | null;
  /** It was signed more than 7 days after it was held. */
  isEnteredLate: boolean;
  /** It is Planned on an Active IEP, and its day has passed. */
  needsRecording: boolean;
  /** It was a Draft or Incomplete when its IEP ended. */
  isUnfinished: boolean;
  /** Somebody proposed a change of it, and nobody decided yet. */
  hasWaitingChange: boolean;
  isHiddenFromGuardian: boolean;
  /** The guardians can read it now. */
  isReadByGuardian: boolean;
  /** The caller holds it: as its provider while it has no substitute, or as the substitute. */
  isMine: boolean;
  /** By its status alone. Only the Today list says before the start that somebody or the Room is busy. */
  canStart: boolean;
  /** It took place before and is entered now, without running. Never while its planned day is still to come. */
  canEnterAsHeld: boolean;
  canRecord: boolean;
  canMarkNotHeld: boolean;
  canSetBack: boolean;
  canSetSubstitute: boolean;
  /** At once. */
  canChange: boolean;
  /** For a Supervisor to decide on. */
  canPropose: boolean;
  canDecide: boolean;
  /** Also once the IEP ended. */
  canSetGuardianView: boolean;
  /** Of the session alone. That of the IEP does not move with it. */
  version: number;
}

export interface IepSessionDay {
  date: string;
  /** Whether the branch has school on this day of the week, also when it is a day off. */
  isSchoolDay: boolean;
  dayOffNameAr: string | null;
  dayOffNameEn: string | null;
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
  /** The 18 of "held 18 of 24". Those that were not held are in the total. */
  held: number;
  hasEnded: boolean;
}

/** A change of a session, or the removal of one of its files, that a Supervisor still has to decide on. */
export interface WaitingSessionChange {
  sessionId: string;
  changeId: string;
  service: IepEntry;
  number: number;
  /** Null when an Incomplete session has none. */
  heldDate: string | null;
  by: IepPerson;
  at: string;
  isOfFile: boolean;
}

/** One school week. */
export interface IepSessionWeek {
  /** Its first school day in the branch, and its last. Null for an IEP that was never activated. */
  startDate: string | null;
  endDate: string | null;
  days: IepSessionDay[];
  services: IepServiceSessions[];
  /** Of the whole IEP, whatever the week, the oldest first. */
  waitingChanges: WaitingSessionChange[];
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

/** What a session needs before it is Complete. `Result`: no objective has one. `Answer` and `File`: at least one that is required. */
export type SessionGap = 'Result' | 'HeldDate' | 'ActualMinutes' | 'Answer' | 'File';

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
  status: ObjectiveStatus;
  responsible: IepPerson | null;
  /** Null when it was not worked on. */
  result: ResultValues | null;
  /** The caller can send another result for it: with the record, or in a change of a Complete session. */
  canRecord: boolean;
  /**
   * Null when only the session is in the way. `BeforeCheck`: it waits for its follow-up check, and the session was held before the day of
   * that.
   */
  notRecordedBecause: 'NotYours' | 'Mastered' | 'BeforeCheck' | 'Stopped' | 'NoResponsible' | null;
  /** Its result is the follow-up check, or would be when there is none yet. */
  isFollowUpCheck: boolean;
}

/** What a session says beside its results. */
export interface SessionDetails {
  heldDate: string | null;
  actualMinutes: number | null;
  sessionNote: string | null;
  internalNote: string | null;
}

/** The whole record of a session before or after a change. */
export interface KeptRecord extends SessionDetails {
  /** Each with the unit that the objective had then. */
  results: {
    objectiveId: string;
    performance: IepText;
    unit: IepText | null;
    result: ResultValues;
  }[];
}

/** A change of a Complete session, whatever became of it. */
export interface SessionChange {
  id: string;
  /** `Applied`: a Supervisor made it, so nobody had to decide. */
  status: 'Waiting' | 'Accepted' | 'Rejected' | 'Applied';
  /** Who proposed or made it. */
  by: IepPerson;
  at: string;
  reason: string;
  before: KeptRecord;
  after: KeptRecord;
  /** Null also when the system rejected it. */
  decidedBy: IepPerson | null;
  decidedAt: string | null;
  rejectReason: string | null;
  /** In its place when the system rejected it. */
  rejectCode: RejectCode | null;
}

/** A session with what is recorded in it. */
export interface IepSessionRecord extends IepSession {
  student: IepStudent;
  iep: { id: string; status: IepStatus; startDate: string | null; endDate: string | null };
  /** It is a Draft that the caller may not read. Then nothing says what is recorded. */
  isContentHidden: boolean;
  /** Null when it is not open. */
  runningSince: string | null;
  /** It is open for twice its planned length or longer. It no longer counts as running, and is saved as before. */
  isLeftOpenTooLong: boolean;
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
  /** The newest first, the rejected ones too. */
  changes: SessionChange[];
  /** In the order in which they are asked. Of a Complete one those that were answered. */
  questions: SessionQuestion[];
  /** Until it is Complete. */
  requiredFiles: RequiredSessionFile[];
  /** The oldest first. */
  files: SessionFile[];
  /** Since it was signed, the newest first. */
  fileRemovals: SessionFileRemoval[];
  /** It was held in a group, so no guardian is ever shown a file of it. Said only to who could show one. */
  areFilesOfGroup: boolean;
  canAddFile: boolean;
  canRequireFile: boolean;
}

/** The whole record of a session, as it is sent. */
export interface SessionRecordValues extends SessionDetails {
  results: (ResultValues & { objectiveId: string })[];
  /** One that is left out stays, and a blank one is cleared. */
  answers?: { questionId: string; answer: string | null }[];
}

/** A session that the caller holds and that needs recording, is a Draft or is Incomplete. */
export interface SessionNeedingAction {
  student: IepStudent;
  session: IepSession;
  runningSince: string | null;
  isLeftOpenTooLong: boolean;
  /** Only of an Incomplete one. */
  missing: SessionGap[] | null;
}
