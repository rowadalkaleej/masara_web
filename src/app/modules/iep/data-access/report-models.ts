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

/** A published report, for a guardian. */
export interface GuardianReport {
  id: string;
  content: ReportContent;
  supervisor: GuardianProvider;
  publishedAt: string;
  /** Null while nobody wrote about it. */
  discussionId: string | null;
}

export interface GuardianReportSummary {
  id: string;
  firstDay: string;
  lastDay: string;
  publishedAt: string;
  /** This guardian opened it before. */
  isOpened: boolean;
}

export type ReportStatus = 'Draft' | 'Discarded' | 'Published';

export interface ReportDecision {
  by: IepPerson;
  at: string;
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
export interface ProgressReport {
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
  created: ReportDecision;
  published: ReportDecision | null;
  discarded: ({ reason: string } & ReportDecision) | null;
  /** The guardian is null when their account was erased since. */
  openings: { guardian: IepPerson | null; openedAt: string }[];
  /** Null while there is none, and for who may not know of it. */
  discussionId: string | null;
  /** The caller writes the comments, publishes and discards. */
  canEdit: boolean;
  version: number;
}

export interface ProgressReportSummary {
  id: string;
  status: ReportStatus;
  firstDay: string;
  lastDay: string;
  created: ReportDecision;
  publishedAt: string | null;
  discardedAt: string | null;
}
