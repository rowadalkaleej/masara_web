import type { IepEntry, IepPerson, IepText, ObjectiveStatus, SectionState } from './models';

/** DTOs of the optional sections of an IEP (`IepSectionMessages.cs` of the API). */

export const SECTIONS = ['BehaviourPlan', 'TransitionPlan', 'FamilyRole', 'Consultation'] as const;
export type SectionName = (typeof SECTIONS)[number];

/** Whether a section is on the IEP. */
export interface IepSection {
  /** What the settings say. */
  state: SectionState;
  /** The settings show it, a Supervisor added it, or somebody wrote in it. */
  isShown: boolean;
  /** A Supervisor added it by hand. */
  isAdded: boolean;
  /** A required section needs one before activation. */
  hasEntry: boolean;
  /** The caller adds it: it is hidden. */
  canAdd: boolean;
  /** The caller hides it again: it was added by hand and nobody wrote in it. */
  canRemove: boolean;
}

/** An objective of the IEP that a section names. */
export interface NamedObjective {
  id: string;
  performance: IepText;
  status: ObjectiveStatus | null;
  isPending: boolean;
}

export const LIKELY_REASONS = ['Attention', 'ItemOrActivity', 'Avoidance', 'Sensory'] as const;
export type LikelyReason = (typeof LIKELY_REASONS)[number];

/** What is written about one target behaviour. All of it is sent together. */
export interface BehaviourValues {
  behaviour: string;
  likelyReason: LikelyReason;
  strategyIds: string[];
  /** A care team member. */
  responsibleId: string;
  replacementBehaviour: string;
  /** When the behaviour happens. */
  whatToDo: string;
  /** The Quantity objective that measures it. */
  objectiveId: string | null;
}

export interface IepBehaviour extends Omit<
  BehaviourValues,
  'strategyIds' | 'responsibleId' | 'objectiveId'
> {
  id: string;
  strategies: IepEntry[];
  responsible: IepPerson;
  objective: NamedObjective | null;
}

export const TRANSITION_TYPES = ['NextStage', 'Inclusion', 'VocationalTraining', 'Work'] as const;
export type TransitionType = (typeof TRANSITION_TYPES)[number];

export interface TransitionActionValues {
  description: string;
  /** Anyone from the staff of the branch. */
  responsibleId: string;
  dueDate: string;
}

export interface IepTransitionAction extends Omit<TransitionActionValues, 'responsibleId'> {
  id: string;
  responsible: IepPerson;
  isDone: boolean;
  /** Null while it is not done. */
  doneAt: string | null;
  doneBy: IepPerson | null;
}

export interface IepTransitionPlan {
  section: IepSection;
  /** Null while there is no plan, like the date. */
  type: TransitionType | null;
  expectedDate: string | null;
  /** By due date. */
  actions: IepTransitionAction[];
}

export interface FamilyContact {
  contactHow: string | null;
  contactHowOften: string | null;
  /** What the family was told. */
  guidance: string | null;
}

/** An objective that the family practises at home. */
export interface IepFamilyPractice {
  id: string;
  objective: NamedObjective;
  instruction: IepText;
  /** The instruction is still the family activity that the catalog suggests. */
  isPrefilled: boolean;
}

export interface IepFamilyRole extends FamilyContact {
  section: IepSection;
  practices: IepFamilyPractice[];
  /** The last one first. Only for the Supervisors and the care team. */
  doneMarks?: IepDoneMark[];
}

/** An activity of an activity request that a guardian marked done, in the words that were sent. */
export interface IepDoneMark {
  id: string;
  objectiveId: string;
  objective: IepText;
  instruction: IepText;
  /** Null for a guardian whose account was erased since. */
  by: IepPerson | null;
  at: string;
  note: string | null;
  photoName: string | null;
}

export interface ConsultationValues {
  heldOn: string;
  participants: string;
  topic: string;
  outcome: string | null;
  notes: string | null;
}

export interface IepConsultation extends ConsultationValues {
  id: string;
  addedBy: IepPerson;
  addedAt: string;
  /** Null while nobody corrected it. */
  correctedBy: IepPerson | null;
  correctedAt: string | null;
  /** The caller corrects it: a Supervisor, or who added it. Only a Supervisor removes it. */
  canEdit: boolean;
}

export interface IepSections {
  behaviourPlan: { section: IepSection; entries: IepBehaviour[] };
  transitionPlan: IepTransitionPlan;
  familyRole: IepFamilyRole;
  /** The last held first. */
  consultation: { section: IepSection; entries: IepConsultation[]; canAddEntry: boolean };
}

/** The place of each section in the answer. */
export const SECTION_KEYS = {
  BehaviourPlan: 'behaviourPlan',
  TransitionPlan: 'transitionPlan',
  FamilyRole: 'familyRole',
  Consultation: 'consultation',
} as const satisfies Record<SectionName, keyof IepSections>;

/** The limits are those of the API. */
export const SECTION_TEXT_MAX = 500;
export const SECTION_LONG_TEXT_MAX = 2000;
export const CONTACT_MAX = 200;
export const TOPIC_MAX = 200;
