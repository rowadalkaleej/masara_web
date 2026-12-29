import { IepStatus, IepStudent, IepText } from './models';
import { ProgressAverage } from './progress-models';

/** DTOs of the branch overview in the Iep module of the API (`OverviewMessages`). */

export const OVERVIEW_KINDS = [
  'ToApprove',
  'Mastery',
  'Reports',
  'Sessions',
  'Conversations',
  'Dates',
] as const;
export type OverviewKind = (typeof OVERVIEW_KINDS)[number];

export const REASON_KINDS = [
  'Referral',
  'DiagnosisToApprove',
  'GuardianUpload',
  'DraftIep',
  'PendingObjective',
  'Suggestion',
  'ToReassign',
  'SessionChange',
  'NeedsRescheduling',
  'RuleMet',
  'ReportToPublish',
  'OverdueConversation',
  'NoImprovement',
  'NoSession',
  'CheckDue',
  'SessionLeftOpen',
  'IepEnding',
  'ReDiagnosisDue',
  'ReviewDate',
] as const;
export type ReasonKind = (typeof REASON_KINDS)[number];

/** Why a student is on the overview. */
export interface OverviewReason {
  kind: ReasonKind;
  /** 0 since today. */
  waitingDays: number;
  /** What a button acts on. Null for whoever only reads, like `iepId`. */
  subjectId: string | null;
  iepId: string | null;
  /** What the student does, when it is about an objective. */
  objective: IepText | null;
}

export interface OverviewRow {
  student: IepStudent;
  reason: OverviewReason;
}

/** `GET overview`. The numbers count students, whatever kind the rows are narrowed by. */
export interface BranchOverview {
  branchId: string;
  branchNameAr: string;
  branchNameEn: string;
  /** False for whoever only reads: they get no buttons. */
  canDecide: boolean;
  waitingForDecision: number;
  worthALook: number;
  nothingWaits: number;
  /** Without those that no student has. */
  kinds: { kind: OverviewKind; students: number }[];
  decisions: OverviewRow[];
  looks: OverviewRow[];
  /** The first school day of the next week, that has not begun, while its Class Schedule is not approved and there is something to plan. */
  weekToApprove: string | null;
}

/** `GET overview/search`: the first ones by name. */
export interface OverviewSearchResult {
  items: OverviewFound[];
  /** There are others too. */
  hasMore: boolean;
}

export interface OverviewFound {
  student: IepStudent;
  branchId: string;
  branchNameAr: string;
  branchNameEn: string;
}

/** How an IEP ended. */
export const IEP_ENDS = ['ByItself', 'ByHand', 'Cancelled', 'NextActivated'] as const;

export const OVERVIEW_REPORTS = ['None', 'ToPublish', 'Published', 'DataChanged'] as const;

/** `GET overview/students/{id}`: an opened row. */
export interface OverviewStudent {
  student: IepStudent;
  branchId: string;
  canDecide: boolean;
  decisions: OverviewReason[];
  looks: OverviewReason[];
  /** The Active one, or the last one that was in force. Null when there was none yet. */
  iep: {
    id: string;
    status: IepStatus;
    /** Null of the Active one, like `endedOn`. */
    endedHow: (typeof IEP_ENDS)[number] | null;
    endedOn: string | null;
    progress: ProgressAverage;
    sessionsHeld: number;
    sessions: number;
    openFlags: number;
  } | null;
  /** The latest one of the student, whichever IEP it is about. */
  report: { status: (typeof OVERVIEW_REPORTS)[number]; publishedOn: string | null };
}
