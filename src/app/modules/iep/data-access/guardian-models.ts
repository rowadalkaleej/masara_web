import type { AccommodationType, IepPlacement } from './accommodation-models';
import type { Direction, IepStudent, IepText, MeasurementType, ObjectiveWording } from './models';
import type { LatestResult, ProgressAverage } from './progress-models';
import type { FamilyContact, LikelyReason, TransitionType } from './section-models';
import type { SessionMode } from './service-models';
import type { GuardianSessionFile } from './session-file-models';
import type { NotHeldReason, ResultValues } from './session-models';

/** DTOs of what a guardian reads of the IEPs of their child (`IepGuardianMessages.cs` of the API). */

export interface GuardianIepTerm {
  id: string;
  nameAr: string;
  nameEn: string;
  startDate: string;
  endDate: string;
  /** The last one that has begun. The page opens on it. */
  isCurrent: boolean;
}

export type GuardianObjectiveStatus = 'NotStarted' | 'InProgress' | 'Mastered' | 'Stopped';

export interface GuardianObjective extends ObjectiveWording {
  status: GuardianObjectiveStatus;
  /** The baseline and the target are in it. */
  measurementType: MeasurementType;
  /** Only of a quantity, like the direction. */
  unit: IepText | null;
  direction: Direction | null;
  baseline: number | null;
  baselineOn: string | null;
  target: number | null;
}

export interface GuardianGoal {
  domain: IepText;
  /** Only of an Academic goal that has one. */
  subject: IepText | null;
  objectives: GuardianObjective[];
}

/** How far the child is with one objective. */
export interface GuardianObjectiveProgress extends Pick<
  GuardianObjective,
  'performance' | 'status' | 'measurementType' | 'unit'
> {
  percent: number | null;
  latest: LatestResult | null;
}

export interface GuardianGoalProgress
  extends ProgressAverage, Pick<GuardianGoal, 'domain' | 'subject'> {
  isMastered: boolean;
  objectives: GuardianObjectiveProgress[];
}

/** With the wording of the objectives, also when the goals are not shown. */
export interface GuardianProgress extends ProgressAverage {
  goals: GuardianGoalProgress[];
}

/** The first and the last day. Those of the IEP when the service has none of its own. */
interface GuardianServiceDays {
  startDate: string;
  endDate: string;
}

/** Somebody whom the child meets. */
export interface GuardianProvider {
  fullName: string;
  fullNameEn: string | null;
}

export interface GuardianService extends GuardianServiceDays {
  service: IepText;
  provider: GuardianProvider;
  sessionsPerWeek: number;
  sessionMinutes: number;
  mode: SessionMode;
}

export interface GuardianSupportService extends GuardianServiceDays {
  service: IepText;
  goal: string;
  activities: string;
  outsideCentre: string | null;
}

export interface GuardianAccommodation {
  accommodation: IepText;
  type: AccommodationType;
  forAllSubjects: boolean;
  subjects: IepText[];
  note: string | null;
}

export interface GuardianTransitionPlan {
  type: TransitionType;
  expectedDate: string;
  actions: { description: string; dueDate: string; isDone: boolean }[];
}

export interface GuardianFamilyRole extends FamilyContact {
  practices: { objective: IepText; instruction: IepText }[];
}

export interface GuardianBehaviour {
  behaviour: string;
  likelyReason: LikelyReason;
  strategies: IepText[];
  replacementBehaviour: string;
  whatToDo: string;
}

export interface GuardianMedicalInformation {
  needToKnow: string | null;
  /** Names and doses. */
  medications: string | null;
}

/** What the child can do in a domain, and what they need. One of the two is there. */
export interface GuardianPresentLevel {
  domain: IepText;
  strengths: IepText | null;
  needs: IepText | null;
}

/** An IEP of the child. A part that the guardian is not shown is not in the answer, and nothing says so. */
export interface GuardianIep {
  id: string;
  status: 'Active' | 'Completed' | 'Cancelled';
  startDate: string;
  endDate: string;
  /** Null while it is Active. */
  endedOn: string | null;
  goalsAndObjectives?: GuardianGoal[];
  services?: GuardianService[];
  accommodations?: GuardianAccommodation[];
  progress?: GuardianProgress;
  placement?: IepPlacement;
  supportServices?: GuardianSupportService[];
  transitionPlan?: GuardianTransitionPlan;
  familyRole?: GuardianFamilyRole;
  behaviourPlan?: GuardianBehaviour[];
  medicalInformation?: GuardianMedicalInformation;
  presentLevel?: GuardianPresentLevel[];
  familyPriorities?: string;
  /** The child's own. */
  studentViews?: string;
}

/** What the child did for one objective. */
export interface GuardianSessionResult extends Omit<ResultValues, 'note'> {
  objective: IepText;
  measurementType: MeasurementType;
  /** Only of a quantity. */
  unit: IepText | null;
}

/** A session that the guardian reads. It has no id. */
export type GuardianSession =
  | {
      service: IepText;
      status: 'Complete';
      heldDate: string;
      heldBy: GuardianProvider;
      actualMinutes: number;
      results: GuardianSessionResult[];
      sessionNote: string | null;
      /** Those that a Supervisor shows. */
      files: GuardianSessionFile[];
    }
  | {
      service: IepText;
      status: 'NotHeld';
      /** Null when it had no day. */
      plannedDate: string | null;
      notHeldReason: NotHeldReason;
    };

export interface GuardianIepPage {
  student: IepStudent;
  /** The current one, and the earlier ones in which an IEP that the guardian sees was in force. The newest first. */
  terms: GuardianIepTerm[];
  /** The term that `ieps` are of. Null without terms. */
  termId: string | null;
  /** The newest first. */
  ieps: GuardianIep[];
}

/** A session in the approved week of the child. */
export interface GuardianWeekSession {
  service: IepText;
  teacher: GuardianProvider;
  /** As it is planned. */
  minutes: number;
  /** The name; null for none. */
  room: string | null;
  /** The day that it had before it was moved; null when it was not. */
  movedFrom: string | null;
}

export interface GuardianWeekDay {
  date: string;
  sessions: GuardianWeekSession[];
}

export interface GuardianWeek {
  /** The first school day. */
  startDate: string;
  endDate: string;
  today: string;
  /** Only those with a session. Empty also while the week is not approved or the guardian is not shown the sessions. */
  days: GuardianWeekDay[];
}
