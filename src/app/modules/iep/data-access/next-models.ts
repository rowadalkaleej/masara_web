import type {
  IepEntry,
  IepObjective,
  IepPerson,
  IepStatus,
  IepText,
  ObjectiveStatus,
} from './models';

/** DTOs of the next IEP, the reopening and the deletion of a Draft (`IepNextMessages.cs` of the API). */

/** The IEP that another one was prepared from: its placement, services and accommodations came from there. */
export interface IepPreparedFrom {
  id: string;
  /** As it is now. */
  status: IepStatus;
  startDate: string | null;
  endDate: string | null;
}

/** What the catalog no longer has as active stayed behind. It is told, and nobody has to do anything. */
export const LEFT_OUT = [
  'LeftOutSessionService',
  'LeftOutSupportService',
  'LeftOutAccommodation',
  'LeftOutSessionForm',
] as const;
/** What came along with a person who has no access. The id is that of the part on this IEP. */
export const NEEDS_SOMEBODY = [
  'SessionServiceProvider',
  'SupportServiceResponsible',
  'BehaviourResponsible',
  'TransitionActionResponsible',
] as const;

/** What came along with an end date of its own, and has ended or ends before this IEP starts. The id is that of the service. */
export const ENDS_BEFORE = ['SessionServiceEnds', 'SupportServiceEnds'] as const;

export interface IepToSettle {
  /** One of the lists above, or `AgeRange` when the student has grown out of it. The API can add others. */
  kind: string;
  /** Null for what stayed behind, and for the Age range. */
  id: string | null;
  name: IepText;
}

/** What is still to be done on a Draft because it came from an earlier IEP. */
export interface IepCarriedOver {
  /** As things are now: what is settled is gone from it, but for what stayed behind. */
  toSettle: IepToSettle[];
  /** False after a re-diagnosis, whose weak points give the objectives. */
  offersObjectives: boolean;
  /** When the first answer was given, also when none was chosen. Null while nobody gave one. */
  objectivesChosenAt: string | null;
}

/** An objective of the earlier IEP that can go on. Its id is that on the earlier IEP. */
export interface ObjectiveToCarry extends Pick<
  IepObjective,
  | 'id'
  | 'performance'
  | 'condition'
  | 'criterion'
  | 'stop'
  | 'measurementType'
  | 'unit'
  | 'direction'
  | 'target'
  | 'baseline'
  | 'baselineOn'
> {
  domain: IepEntry;
  subject: IepEntry | null;
  status: Exclude<ObjectiveStatus, 'Mastered'>;
  /** Before anybody chooses. */
  isTicked: boolean;
  /** Who takes it along. Null when who had it has no access any more. */
  responsible: IepPerson | null;
  /** The names of the points that it covers. */
  points: IepText[];
  /** The objective of this IEP that it is already. */
  objectiveId: string | null;
}

export interface IepCarryOver {
  preparedFrom: IepPreparedFrom;
  objectivesChosenAt: string | null;
  /** Those that are worked on first, and then the stopped ones. */
  objectives: ObjectiveToCarry[];
}

/** What keeps a Draft from being deleted, in `keeps` of the refusal. */
export const KEEPS = ['Attachment', 'Review'] as const;
