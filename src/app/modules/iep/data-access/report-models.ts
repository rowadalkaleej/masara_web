import type { GuardianObjectiveStatus, GuardianProvider } from './guardian-models';
import type { Direction, IepPerson, IepStudent, IepText, MeasurementType } from './models';

/** DTOs of the progress reports (`GuardianReportMessages.cs` and `ReportMessages.cs` of the API). */

export interface ReportStudent {
  fullNameAr: string;
  fullNameEn: string | null;
  /** Null when nobody knows it. */
  gender: 'Male' | 'Female' | null;
}

export interface ReportResult {
  value: number;
  /** Null when nobody knows the day of a baseline. */
  date: string | null;
}

export type ReportChange = { date: string } &
  /** One that was changed before a reason was asked for has none. */
  (
    | { kind: 'TargetChanged'; from?: number | null; to?: number | null; reason?: string }
    | { kind: 'Mastered' | 'Stopped'; reason?: string }
    | { kind: 'Reopened' }
  );

export type SkillWord = 'JustStarting' | 'Progressing' | 'CloseToMastery' | 'Mastered';

export interface SkillProgress {
  word: SkillWord;
  /** How many of the five steps are filled. Without it there is no bar. */
  steps?: number;
  /** All numbers are in it. */
  measurementType: MeasurementType;
  /** Only of a quantity. */
  unit?: IepText;
  direction: Direction;
  /** The result at the start of the period. */
  start: ReportResult | null;
  now: ReportResult | null;
  target: number | null;
  baseline: ReportResult | null;
  /** By day. */
  points: { value: number; date: string }[];
  followUpCheck?: 'Holding' | 'WorkedOnAgain';
}

/** An objective, as the guardians call it. A part that they are not shown is not there. */
export interface ReportSkill {
  name: IepText;
  status: GuardianObjectiveStatus;
  /** The Supervisor's. */
  comment?: string;
  /** Those of the period, the first one first. */
  changes?: ReportChange[];
  progress?: SkillProgress;
  /** The next IEP took it over. Not there when nobody knows. */
  carriesOver?: boolean;
}

export interface ReportSessions {
  total: number;
  held: number;
  notHeld: number;
  reasons: { reason: 'StudentAbsent' | 'StaffAbsent' | 'SchoolClosed' | 'Other'; count: number }[];
  beingCompleted: number;
  notRecorded: number;
}

/** The letter. */
export interface ReportContent {
  firstDay: string;
  lastDay: string;
  student: ReportStudent;
  /** Not there when no skill is shown. */
  headline?: { masteredInPeriod: number; workingOn: number };
  message: string | null;
  /** In the order of the IEP. */
  skills?: ReportSkill[];
  atHome?: { skill: IepText; instruction: IepText }[];
  sessions?: ReportSessions;
}

/** `OnDemand` is one that a Supervisor made for days of their own choice. */
export type ReportKind = 'OnDemand' | 'Term' | 'Final';

/** The names of a term as they were when the report was made. */
export interface ReportTerm {
  name: IepText;
  academicYear: IepText;
}

/** What a report is, beside what it says. */
export interface ReportAbout {
  kind: ReportKind;
  /** Only of a Term report. */
  term: ReportTerm | null;
  /** The IEP was reopened on that day, after this Final report was published. */
  iepReopenedOn: string | null;
}

/** What the guardians read of a report beside the letter. */
export interface GuardianReportAbout extends ReportAbout {
  /** The day on which this version was published. Null on a first one. */
  updatedOn: string | null;
}

/** The same of a report that is open, with what its note about the reopening says. */
export interface OpenReportAbout extends GuardianReportAbout {
  /** The IEP is Active again, or it ended and the next version is a Draft. Otherwise nobody knows of one to come. */
  newFinalReportComes: boolean;
}

/** A published report, for a guardian. */
export interface GuardianReport extends OpenReportAbout {
  /** That of the newest version, also when an older one was asked for. */
  id: string;
  content: ReportContent;
  supervisor: GuardianProvider;
  publishedAt: string;
  /** Null while nobody wrote about it. */
  discussionId: string | null;
}

export interface GuardianReportSummary extends GuardianReportAbout {
  id: string;
  firstDay: string;
  lastDay: string;
  publishedAt: string;
  /** This guardian opened it before. */
  isOpened: boolean;
}

/** `Replaced`: a newer version was published. */
export type ReportStatus = 'Draft' | 'Discarded' | 'Published' | 'Replaced' | 'Withdrawn';

export interface ReportDecision {
  by: IepPerson;
  at: string;
}

/** Who made a report. Null when the system prepared it. */
export interface ReportCreated {
  by: IepPerson | null;
  at: string;
}

/** Why the system discarded a Draft. */
export const DISCARD_CODES = ['IepReopened', 'ReportWithdrawn'] as const;

/** By a person with a reason, or by the system with a code. */
export type ReportDiscard = { at: string } & (
  | { by: IepPerson; reason: string; code: null }
  | { by: null; reason: null; code: (typeof DISCARD_CODES)[number] }
);

/** One of the versions of a report. A discarded Draft is not among them. */
export interface ReportVersion {
  id: string;
  versionNumber: number;
  status: Exclude<ReportStatus, 'Discarded'>;
  publishedAt: string | null;
  iepReopenedOn: string | null;
}

/** An objective that the report is about, for what the staff write on it. */
export interface ReportObjective {
  objectiveId: string;
  performance: IepText;
  status: GuardianObjectiveStatus;
  /** For the guardians. */
  comment: string | null;
  /** For the team only. */
  note: ({ text: string } & ReportDecision) | null;
  canNote: boolean;
}

/** A report, for the staff. */
export interface ProgressReport extends ReportAbout {
  id: string;
  iepId: string;
  student: IepStudent;
  status: ReportStatus;
  /** What the guardians read. That of a Draft is worked out at each reading. */
  content: ReportContent;
  /** In the order of the skills of the content, and also there when that has none. */
  objectives: ReportObjective[];
  /** Of the content. Null when there is nothing to publish. */
  fingerprint: string | null;
  /** The guardians see something of the IEP. Without that it is not published. */
  isShownToGuardians: boolean;
  created: ReportCreated;
  published: ReportDecision | null;
  discarded: ReportDiscard | null;
  withdrawn: ({ reason: string } & ReportDecision) | null;
  /** Why the IEP was reopened. The guardians never read it. */
  iepReopeningReason: string | null;
  /** As the guardians have it. */
  newFinalReportComes: boolean;
  /** A session of its period changed after it was published. */
  dataChanged: boolean;
  /** From 1. */
  versionNumber: number;
  /** The newest first, this one too. */
  versions: ReportVersion[];
  /** The version that this one follows. */
  followsId: string | null;
  /** The guardian is null when their account was erased since. */
  openings: { guardian: IepPerson | null; openedAt: string }[];
  /** Null while there is none, and for who may not know of it. */
  discussionId: string | null;
  /** The conversation in which a guardian asked for it, for the Supervisors only. */
  reportRequestId: string | null;
  /** The caller writes the comments, publishes and discards. */
  canEdit: boolean;
  canMakeNewVersion: boolean;
  canWithdraw: boolean;
  version: number;
}

export interface ProgressReportSummary extends ReportAbout {
  id: string;
  status: ReportStatus;
  firstDay: string;
  lastDay: string;
  versionNumber: number;
  dataChanged: boolean;
  created: ReportCreated;
  publishedAt: string | null;
  discardedAt: string | null;
  replacedAt: string | null;
  withdrawnAt: string | null;
}
