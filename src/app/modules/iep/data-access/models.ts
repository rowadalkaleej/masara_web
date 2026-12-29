import type {
  IepAccommodations,
  IepFile,
  IepPlacement,
  IepSessionForm,
} from './accommodation-models';
import type { IepGuardianView, IepTeamMeeting } from './activation-models';
import type { IepEnded, IepEnding, RejectCode } from './ending-models';
import type { IepCarriedOver, IepPreparedFrom } from './next-models';
import type { FollowUpCheck, ObjectiveProgress, ProgressAverage } from './progress-models';
import type { IepReviews } from './review-models';
import type { IepSections } from './section-models';
import type { IepServices } from './service-models';

/** DTOs of the IEPs in the Iep module of the API (`Iep.Contracts.Ieps`). */

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface IepStudent {
  id: string;
  studentNumber: string;
  fullNameAr: string;
  fullNameEn: string | null;
}

export interface IepPerson {
  id: string;
  fullName: string;
  fullNameEn: string | null;
}

/** An entry of the catalog with the names it had when it was picked. */
export interface IepEntry {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface IepText {
  ar: string | null;
  en: string | null;
}

export const IEP_STATUSES = ['Draft', 'Active', 'Completed', 'Cancelled'] as const;
export type IepStatus = (typeof IEP_STATUSES)[number];

export interface IepAgeRange extends IepEntry {
  startMonths: number;
  /** Not included. */
  endMonths: number;
  /** A Supervisor chose it. False when it follows from the student's age. */
  isChosen: boolean;
}

export const IEP_LENGTHS = ['EndOfAcademicYear', 'Months'] as const;
export const SECTION_STATES = ['Hidden', 'Shown', 'Required'] as const;
export const GUARDIAN_PARTS = [
  'GoalsAndObjectives',
  'Services',
  'Accommodations',
  'Progress',
  'Placement',
  'SupportServices',
  'TransitionPlan',
  'FamilyRole',
  'SessionDetailsAndNotes',
  'BehaviourPlan',
  'MedicalInformation',
  'PresentLevel',
  'FamilyPriorities',
  'StudentViews',
] as const;

export type IepLength = (typeof IEP_LENGTHS)[number];
export type SectionState = (typeof SECTION_STATES)[number];
export type GuardianPart = (typeof GUARDIAN_PARTS)[number];

/** Reach the target in this many sessions, in a row or not. */
export interface MasteryRule {
  sessions: number;
  consecutive: boolean;
}

/** What an IEP takes from its template. A rule that is off is null. */
export interface IepSettingsValues {
  length: IepLength;
  /** Only with the length `Months`. */
  lengthMonths: number | null;
  noticeDays: number;
  graceDays: number;
  behaviourPlan: SectionState;
  transitionPlan: SectionState;
  familyRole: SectionState;
  consultation: SectionState;
  sessionsWithoutImprovement: number | null;
  daysWithoutSession: number | null;
  followUpCheckDays: number | null;
  masteryRule: MasteryRule;
  guardianSees: GuardianPart[];
}

export interface IepSettings extends IepSettingsValues {
  /** The names of those a person changed. Another template leaves them as they are. */
  changedByHand: string[];
}

export type MeasurementType = 'Rating' | 'Quantity' | 'PercentCorrect';
export type Direction = 'HigherIsBetter' | 'LowerIsBetter';

/** A weak point or a strength of the diagnosis that goes into the IEP. */
export interface IepPoint {
  id: string;
  skillItemId: string;
  nameAr: string;
  nameEn: string;
  type: 'Rating' | 'Quantity' | 'YesNo';
  unit: IepText | null;
  target: number | null;
  direction: Direction | null;
  rating: number | null;
  value: number | null;
  isYes: boolean | null;
  scoredOn: string | null;
  isStrength: boolean;
  priority: number | null;
  /** Who signed the section of the diagnosis it comes from. */
  author: IepPerson;
  /**
   * Only of a point without an objective: `Pick` when the catalog links objectives to its skill item, `Objective` when it
   * links none.
   */
  waitsFor: 'Pick' | 'Objective' | null;
}

export type ObjectiveStatus = 'NotStarted' | 'InProgress' | 'RuleMet' | 'Mastered' | 'Stopped';
export type OwnTextState = 'Waiting' | 'Rejected' | 'Approved';

/** Where an objective in somebody's own words stands. */
export interface IepOwnText {
  state: OwnTextState;
  author: IepPerson;
  /** The last time it was sent for a decision. */
  sentAt: string;
  /** Only of one that a Supervisor rejected. */
  rejectReason: string | null;
  /** In its place when the system rejected it. */
  rejectCode: RejectCode | null;
  /** Null while it waits, and when the system rejected it. */
  decidedBy: IepPerson | null;
  decidedAt: string | null;
}

/** What the student does, in which condition, and how well. */
export interface ObjectiveWording {
  performance: IepText;
  condition: IepText;
  criterion: IepText;
}

export interface ObjectiveMastery {
  by: IepPerson;
  at: string;
  /** Always there when the mastery rule was not met. */
  reason: string | null;
  /** Null when none is asked for. */
  followUpCheck: FollowUpCheck | null;
}

/** That an objective needs review, by one of two rules. It changes nothing about the objective. */
export interface ReviewFlag {
  id: string;
  /** The last results are no better than those before, or it had no session for some days. The settings of the IEP have the numbers. */
  kind: 'NoImprovement' | 'NoSession';
  since: string;
  /** The last one. The flag stays until its rule no longer holds or somebody dismisses it. */
  answer: ReviewFlagAnswer | null;
}

export interface ReviewFlagAnswer {
  by: IepPerson;
  at: string;
  /** Null when the target or the mastery rule was changed. */
  note: string | null;
}

export interface IepObjective extends ObjectiveWording {
  id: string;
  /** Null for one in own words. */
  catalogObjectiveId: string | null;
  /** Null on a Draft, and of a Pending objective. */
  status: ObjectiveStatus | null;
  /** In own words and not approved, also when it was rejected. */
  isPending: boolean;
  ownText: IepOwnText | null;
  stop: { reason: string; by: IepPerson; at: string } | null;
  /** Only of a Mastered one, and never on paper. */
  mastery: ObjectiveMastery | null;
  /** The diagnoses of the student that offered it. */
  sourceDiagnoses: IepEntry[];
  /** The baseline and the target are in it. */
  measurementType: MeasurementType;
  unit: IepText | null;
  direction: Direction | null;
  /** Only of a percent, like the minimum of attempts. */
  trials: number | null;
  minimumAttempts: number | null;
  /** Null when the diagnosis has no score that can be read in this measure. */
  baseline: number | null;
  baselineOn: string | null;
  isBaselineCorrected: boolean;
  target: number | null;
  masteryRule: MasteryRule;
  priority: number | null;
  responsible: IepPerson | null;
  suggestedStrategy: IepEntry | null;
  suggestedFamilyActivity: IepText | null;
  /** What it covers, or covered when it was stopped. */
  points: IepPoint[];
  canEdit: boolean;
  /** Its target and its mastery rule: all that still changes of a Mastered one. Whoever has `canEdit` has this too. */
  canEditTarget: boolean;
  canEditWording: boolean;
  canChangeResponsible: boolean;
  canCorrectBaseline: boolean;
  canStop: boolean;
  /** Unless it is Rule met this needs a reason. */
  canMaster: boolean;
  canReopen: boolean;
  canRemove: boolean;
  canDecide: boolean;
  /** Null when it has no status. */
  progress: ObjectiveProgress | null;
  /** The open ones. Who has `canEdit` answers and dismisses them. Never on paper. */
  reviewFlags: ReviewFlag[];
}

/** What a person fills in on an objective. All of it is sent together. */
export interface ObjectiveValues {
  measurementType: MeasurementType;
  unit: IepText | null;
  direction: Direction | null;
  target: number;
  trials: number | null;
  minimumAttempts: number | null;
  masteryRule: MasteryRule;
  strategyId: string | null;
  priority: number | null;
  pointIds: string[];
}

/** An objective of the catalog that can be put on the IEP. */
export interface OfferedObjective extends ObjectiveWording {
  id: string;
  code: string;
  domain: IepEntry;
  subject: IepEntry | null;
  measurementType: MeasurementType;
  target: number | null;
  /** Null: it gets that of a checklist, or the default one of the IEP. */
  masteryRule: MasteryRule | null;
  suggestedStrategy: IepEntry | null;
  suggestedFamilyActivity: IepText | null;
  sourceDiagnoses: IepEntry[];
  /** None: it is for all ages. */
  ageRanges: IepEntry[];
  /** The points of the IEP it may be picked for. */
  pointIds: string[];
  /** The objective of the IEP that has it already. It is not picked again. */
  objectiveId: string | null;
}

export interface ObjectiveOffer {
  /** Those of the Age range of the IEP, and those of all ages. */
  objectives: OfferedObjective[];
  otherAgesCount: number;
  otherAges: OfferedObjective[];
}

/** An objective in own words: for points, or else for a domain, with a subject in the Academic one. */
export interface NewPendingObjective {
  wording: ObjectiveWording;
  pointIds: string[];
  domainId: string | null;
  subjectId: string | null;
}

export interface IepGoal {
  id: string;
  domain: IepEntry;
  /** Only of an Academic goal; null there while no objective gives it one. */
  subject: IepEntry | null;
  objectives: IepObjective[];
  pointsWithoutObjective: IepPoint[];
  /** Null on a Draft. */
  progress: ProgressAverage | null;
  /** All its objectives are Mastered or Stopped, and at least one is Mastered. */
  isMastered: boolean;
}

export interface IepPresentLevel {
  id: string;
  domain: IepEntry;
  strengths: IepText;
  needs: IepText;
}

export interface IepCareTeamMember {
  user: IepPerson;
  /** False for someone who no longer works as a teacher or specialist in the student's branch. */
  hasAccess: boolean;
  isOutsideSpecialization: boolean;
  /** How many objectives of this IEP they are responsible for. */
  responsibleFor: number;
}

/** An IEP in the list of its student. */
export interface IepSummary {
  id: string;
  status: IepStatus;
  createdAt: string;
  activateBy: string;
  /** The day it was activated. Null on a Draft, like the end date. */
  startDate: string | null;
  /** The last day. */
  endDate: string | null;
  ageRange: IepAgeRange | null;
  template: IepEntry;
  /** Only on the newest one: the caller can have a new Draft made from the last approved diagnosis. */
  canMakeNewDraft: boolean;
  /** The IEP in the same list that it was prepared from. */
  preparedFromId: string | null;
  /** It is Active, and the student has no Draft. */
  canPrepareNext: boolean;
  /** It ended after it was Active, and no other IEP is Active. */
  canReopen: boolean;
  /** It is a Draft without an attachment or a review. */
  canDelete: boolean;
}

/** The whole IEP, as its reader may see it. */
export interface Iep extends Omit<IepSummary, 'canMakeNewDraft' | 'preparedFromId'> {
  student: IepStudent;
  educationalDiagnosisId: string;
  /** The student's age on the day the IEP was made. */
  ageInMonths: number;
  /** When a Supervisor pressed start on the first screen; null until then. */
  setUpAt: string | null;
  settings: IepSettings;
  academicServices: IepGoal[];
  skillServices: IepGoal[];
  services: IepServices;
  accommodations: IepAccommodations;
  /** Null while none was chosen. */
  placement: IepPlacement | null;
  /** What the sessions of this IEP will ask. */
  sessionForms: IepSessionForm[];
  classTimetable: IepFile | null;
  /** Those that were replaced, the newest first. Null for who may not open them. */
  earlierClassTimetables: IepFile[] | null;
  sections: IepSections;
  /** Null while none was recorded. */
  teamMeeting: IepTeamMeeting | null;
  /** None is needed. */
  reviews: IepReviews;
  /** Null until the activation: the guardian sees nothing before. */
  guardianView: IepGuardianView | null;
  presentLevel: IepPresentLevel[];
  familyPriorities: string | null;
  studentViews: string | null;
  careTeam: IepCareTeamMember[];
  requiredSpecializations: { specialization: IepEntry; isCovered: boolean }[];
  canEdit: boolean;
  canSwitchTemplate: boolean;
  /** The caller activates it while it is a Draft. What still stands in the way is in `IepActivation`. */
  canActivate: boolean;
  /** The caller picks an objective, or writes one in own words. */
  canAddObjective: boolean;
  /** Null before the notice period, and on an IEP that is not Active. */
  ending: IepEnding | null;
  /** Null while it is open. */
  ended: IepEnded | null;
  canChangeEndDate: boolean;
  /** While it is Active. Something can still wait for a Supervisor, and be in the way. */
  canComplete: boolean;
  /** While it is a Draft or Active. */
  canCancel: boolean;
  /** In any status. Each print is logged. */
  canPrint: boolean;
  /** Now, whatever the status of the IEP. Nothing starts by itself. */
  canStartReDiagnosis: boolean;
  /** Null when nothing came from an earlier IEP. */
  preparedFrom: IepPreparedFrom | null;
  /** Only on a Draft that was prepared from another IEP, and only for who may change it. */
  carriedOver: IepCarriedOver | null;
  /** Over all its objectives. Null on a Draft. */
  progress: ProgressAverage | null;
  version: number;
}

export interface OfferedAgeRange extends IepEntry {
  startMonths: number;
  endMonths: number;
  /** The student's age on the IEP is in it. */
  holdsAge: boolean;
}

export interface OfferedTemplate extends IepEntry {
  isStandard: boolean;
  whenToUse: IepText | null;
  /** From the youngest. None: it is for all ages. */
  ageRanges: IepEntry[];
  /** It is for the Age range of the IEP, or for every age. */
  fitsAgeRange: boolean;
  settings: IepSettingsValues;
}

/** What a Supervisor chooses from when they set up an IEP. */
export interface SetUpOptions {
  ageRanges: OfferedAgeRange[];
  /** The active ones. The one the IEP has can be missing, when it is no longer active. */
  templates: OfferedTemplate[];
  /** The template that a new IEP of the same Age range starts on. */
  ageRangeTemplateId: string;
}

export interface AgeRangeChosen {
  iep: Iep;
  /** The template of the new Age range, when the page has to ask whether to switch to it. */
  otherTemplate: IepEntry | null;
}

/** A name in both languages, or a `value` that is the same in both. */
export interface HistoryValue {
  value: string | null;
  ar: string | null;
  en: string | null;
}

export interface HistoryChange {
  field: string;
  before: HistoryValue | null;
  after: HistoryValue | null;
  /** The domain of a present level, the performance of an objective, or the name of any other part or entry. */
  of: HistoryValue | null;
}

export type HistoryKind =
  | 'Created'
  | 'AgeRangeChosen'
  | 'TemplateSwitched'
  | 'SetUp'
  | 'SettingsChanged'
  | 'PresentLevelChanged'
  | 'FamilyPrioritiesChanged'
  | 'StudentViewsChanged'
  | 'PresentLevelAdded'
  | 'ObjectiveAdded'
  | 'ObjectiveChanged'
  | 'ResponsibleChanged'
  | 'BaselineCorrected'
  | 'ObjectiveStopped'
  | 'ObjectiveMastered'
  | 'ObjectiveReopened'
  | 'ObjectiveRemoved'
  | 'PendingObjectiveWritten'
  | 'PendingObjectiveChanged'
  | 'PendingObjectiveApproved'
  | 'PendingObjectiveRejected'
  | 'SessionServiceAdded'
  | 'SessionServiceChanged'
  | 'SessionServiceEnded'
  | 'SessionServiceRemoved'
  | 'ServiceProviderChanged'
  | 'SupportServiceAdded'
  | 'SupportServiceChanged'
  | 'SupportServiceEnded'
  | 'SupportServiceRemoved'
  | 'StaffMedicalNoteChanged'
  | 'MedicationsChanged'
  | 'AccommodationAdded'
  | 'AccommodationChanged'
  | 'AccommodationRemoved'
  | 'PlacementChosen'
  | 'SessionFormAdded'
  | 'SessionFormRemoved'
  | 'ClassTimetableAttached'
  | 'SectionAdded'
  | 'SectionRemoved'
  | 'BehaviourAdded'
  | 'BehaviourChanged'
  | 'BehaviourRemoved'
  | 'TransitionPlanChanged'
  | 'TransitionPlanRemoved'
  | 'TransitionActionAdded'
  | 'TransitionActionChanged'
  | 'TransitionActionRemoved'
  | 'FamilyRoleChanged'
  | 'FamilyPracticeAdded'
  | 'FamilyPracticeChanged'
  | 'FamilyPracticeRemoved'
  | 'ConsultationAdded'
  | 'ConsultationChanged'
  | 'ConsultationRemoved'
  | 'Activated'
  | 'GuardianViewChanged'
  | 'TeamMeetingRecorded'
  | 'MeetingCopyAttached'
  | 'ReviewRecorded'
  | 'ReviewCorrected'
  | 'ReviewRemoved'
  | 'ReviewViewWritten'
  | 'ReviewFileAttached'
  | 'EndDateChanged'
  | 'Completed'
  | 'Cancelled'
  | 'ObjectivesCarriedOver'
  | 'Reopened'
  | 'ExtraSessionAdded'
  | 'PlannedDateChanged'
  | 'SessionStarted'
  | 'SessionStartUndone'
  | 'SessionRecorded'
  | 'SessionSigned'
  | 'SessionCompleted'
  | 'SessionNotHeld'
  | 'SessionSetBack'
  | 'SubstituteChanged'
  | 'SessionGuardianViewChanged'
  | 'SessionChangeProposed'
  | 'SessionChangeAccepted'
  | 'SessionChangeApplied'
  | 'SessionChangeRejected'
  | 'SessionFileRequired'
  | 'SessionFileNoLongerRequired'
  | 'SessionFileRemovalProposed'
  | 'SessionFileRemoved'
  | 'SessionFileRemovalRejected'
  | 'SessionFileGuardianViewChanged'
  | 'ReportCreated'
  | 'ReportCommentChanged'
  | 'ReportNoteChanged'
  | 'ReportDiscarded'
  | 'ReportPublished'
  | 'ReportOpened'
  | 'ReportPrepared'
  | 'ReportNewVersion'
  | 'ReportWithdrawn'
  | 'ReportDiscardedBySystem'
  | 'ReviewFlagAnswered'
  | 'ReviewFlagDismissed';

export interface HistoryItem {
  id: string;
  kind: HistoryKind;
  /** Null when the system did it, and of a `ReportOpened` when the account of the guardian was erased since. */
  by: IepPerson | null;
  at: string;
  changes: HistoryChange[];
}

/** The most entries that a lookup of the API gives. */
export const ALL_ENTRIES = 500;
/** The longest a note can be, and a reason. */
export const NOTE_MAX = 2000;
/** The longest the name of an outside centre can be. */
export const CENTRE_MAX = 200;
/** The longest each text of a present level can be. */
export const PRESENT_LEVEL_MAX = 20_000;
/** The longest each part of the wording of an objective can be. */
export const WORDING_MAX = { performance: 200, condition: 2000, criterion: 2000 } as const;
