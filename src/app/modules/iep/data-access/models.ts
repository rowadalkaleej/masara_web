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

export type IepStatus = 'Draft' | 'Active' | 'Completed' | 'Cancelled';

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
  'PhotosVideosAndFiles',
  'BehaviourPlan',
  'MedicalInformation',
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
}

export interface IepObjective {
  id: string;
  catalogObjectiveId: string;
  performance: IepText;
  condition: IepText;
  criterion: IepText;
  /** The baseline and the target are in it. */
  measurementType: MeasurementType;
  unit: IepText | null;
  direction: Direction | null;
  /** Null when the diagnosis has no score that can be read in this measure. */
  baseline: number | null;
  baselineOn: string | null;
  target: number | null;
  masteryRule: MasteryRule;
  priority: number | null;
  responsible: IepPerson | null;
  suggestedStrategy: IepEntry | null;
  suggestedFamilyActivity: IepText | null;
  points: IepPoint[];
}

export interface IepGoal {
  id: string;
  domain: IepEntry;
  /** Only of an Academic goal; null there while no objective gives it one. */
  subject: IepEntry | null;
  objectives: IepObjective[];
  pointsWithoutObjective: IepPoint[];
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
  ageRange: IepAgeRange | null;
  template: IepEntry;
}

/** The whole IEP, as its reader may see it. */
export interface Iep extends IepSummary {
  student: IepStudent;
  educationalDiagnosisId: string;
  /** The student's age on the day the IEP was made. */
  ageInMonths: number;
  /** When a Supervisor pressed start on the first screen; null until then. */
  setUpAt: string | null;
  settings: IepSettings;
  academicServices: IepGoal[];
  skillServices: IepGoal[];
  presentLevel: IepPresentLevel[];
  familyPriorities: string | null;
  studentViews: string | null;
  careTeam: IepCareTeamMember[];
  requiredSpecializations: { specialization: IepEntry; isCovered: boolean }[];
  canEdit: boolean;
  canSwitchTemplate: boolean;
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
  /** The domain of a present level. */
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
  | 'StudentViewsChanged';

export interface HistoryItem {
  id: string;
  kind: HistoryKind;
  by: IepPerson;
  at: string;
  changes: HistoryChange[];
}

/** The longest a note can be. */
export const NOTE_MAX = 2000;
/** The longest each text of a present level can be. */
export const PRESENT_LEVEL_MAX = 20_000;
