import { CareTeamCandidate, CatalogName, PersonRef, StudentRef } from './models';

/** DTOs of the diagnosis sections (`/api/v1/diagnosis/sections/...`). */

export type EducationalDiagnosisState = 'InProgress' | 'Submitted' | 'Approved' | 'Cancelled';
export type SectionState = 'Open' | 'Returned' | 'Signed';

/** A section in the list of its educational diagnosis. */
export interface SectionSummary {
  id: string;
  discipline: CatalogName;
  state: SectionState;
  /** Null when the Supervisors fill it. */
  assignee: PersonRef | null;
  /** Not signed, and its assignee has left the care team. */
  needsReassign: boolean;
  isFromOutsideReport: boolean;
  answered: number;
  itemCount: number;
  returnReason: string | null;
  signedBy: PersonRef | null;
  signedAt: string | null;
  canFill: boolean;
  isHiddenFromGuardian: boolean;
}

/** A discipline that can still be picked. A suggested one is linked to a current medical diagnosis of the student. */
export interface SectionOption {
  discipline: CatalogName;
  isSuggested: boolean;
}

/** Someone a section can be given to. */
export interface SectionCandidate extends CareTeamCandidate {
  /** On the student's care team already. Anyone else joins it with the section. */
  isMember: boolean;
}

export interface ToolScore {
  name: string;
  value: string;
}

export interface ToolResult {
  tool: CatalogName;
  /** `yyyy-MM-dd` */
  appliedOn: string;
  scores: ToolScore[];
}

export type SkillItemType = 'Rating' | 'Quantity' | 'YesNo';
export type YesNoAnswer = 'Yes' | 'No' | 'NotAssessed';

/** A skill item on a section, with its wording as it was when it was put there. */
export interface SectionItem {
  id: string;
  skillItemId: string;
  nameAr: string;
  nameEn: string;
  type: SkillItemType;
  skillArea: CatalogName;
  unit: UnitName | null;
  target: number | null;
  direction: 'HigherIsBetter' | 'LowerIsBetter' | null;
  /** A whole number from 0 to 10. */
  rating: number | null;
  value: number | null;
  /** Of a yes or no item only. */
  answer: YesNoAnswer | null;
  note: string | null;
  isNoteInternal: boolean;
  ageFromMonths: number | null;
  ageToMonths: number | null;
  /** For an older student than this one was on the day the diagnosis started: no percentage counts it. */
  isAboveAge: boolean;
  /** Null, with `checklistSection`, on an item that no checklist brought. */
  checklistId: string | null;
  checklistSection: BilingualText | null;
  /** Worked out by the API on every read, from the saved answer and the line in force. */
  isWeakPoint: boolean;
  /** The last signed one. After a return it is where the next signing starts. */
  proposal: Proposal | null;
  /** What a Supervisor made of the proposal at approval. Null until then. */
  decision: ConfirmedDecision | null;
  /** In a re-diagnosis, the result in the diagnosis it was copied from. It never changes. */
  earlier: EarlierResult | null;
  /** In an open re-diagnosis, of the objective that is linked to it on the IEP. Null when there is none. */
  sessionResults: LinkedSessionResults | null;
}

/** For information: they never fill an answer in, and no percentage counts them. */
export interface LinkedSessionResults {
  /** What the student does, in the words of the objective. */
  performanceAr: string | null;
  performanceEn: string | null;
  measurementType: 'Rating' | 'Quantity' | 'PercentCorrect';
  /** Only of a quantity. */
  unit: UnitName | null;
  /** Three at most, the latest one last. `date` is `yyyy-MM-dd`. */
  results: { date: string; value: number }[];
}

/** With what the item was at that time: it may have been measured differently. */
export interface EarlierResult extends Pick<
  SectionItem,
  'type' | 'unit' | 'target' | 'direction' | 'rating' | 'value' | 'answer' | 'isWeakPoint'
> {
  /** `yyyy-MM-dd` */
  date: string;
}

/** What can be decided for a weak point. A strength can only be added to the IEP. */
export const PROPOSED_DECISIONS = ['AddToIep', 'Monitor', 'NoAction'] as const;
export type ProposedDecision = (typeof PROPOSED_DECISIONS)[number];

/** What the member who signs a section proposes for one of its skill items. */
export interface ProposalInput {
  itemId: string;
  decision: ProposedDecision;
  /** From 1, the most urgent. A strength can go without. */
  priority: number | null;
  note: string | null;
  isNoteInternal: boolean;
}

export interface Proposal extends Omit<ProposalInput, 'itemId'> {
  proposedBy: PersonRef;
  proposedAt: string;
}

/** The decision of the Supervisor who approved the diagnosis. The proposal stays beside it as it was. */
export interface ConfirmedDecision extends Omit<ProposalInput, 'itemId'> {
  confirmedBy: PersonRef;
  confirmedAt: string;
}

/** What the API suggests for a weak point that came from a checklist. */
export interface DefaultProposal {
  itemId: string;
  decision: 'AddToIep' | 'Monitor';
  priority: number;
}

export interface BilingualText {
  ar: string;
  en: string;
}

/** The unit of a quantity. The catalog may have it in one language only. */
export interface UnitName {
  ar: string | null;
  en: string | null;
}

/** A checklist on a section, in the version that its diagnosis keeps. */
export interface SectionChecklist {
  checklistId: string;
  name: BilingualText;
  versionNumber: number;
  addedBy: PersonRef;
  addedAt: string;
  /** In the order they are filled in. */
  sections: { name: BilingualText; percentage: number | null }[];
}

/** An exact number from 0 to 100 over the checklist items that count, or null when none does. */
export interface SkillAreaPercentage {
  skillArea: CatalogName;
  percentage: number | null;
}

/** What the ratings `from` to `to` mean, from the catalog. */
export interface RatingRange {
  from: number;
  to: number;
  nameAr: string;
  nameEn: string;
}

export interface OutsideReport {
  centreName: string;
  /** Null, like the size, for a reader who may not open the file. */
  fileName: string | null;
  contentType: string;
  sizeBytes: number | null;
  addedBy: PersonRef;
  addedAt: string;
}

export interface SectionDetails {
  id: string;
  educationalDiagnosisId: string;
  diagnosisState: EducationalDiagnosisState;
  student: StudentRef;
  discipline: CatalogName;
  state: SectionState;
  assignee: PersonRef | null;
  assignedAt: string | null;
  needsReassign: boolean;
  returnReason: string | null;
  returnedBy: PersonRef | null;
  returnedAt: string | null;
  signedBy: PersonRef | null;
  signedAt: string | null;
  outsideReport: OutsideReport | null;
  observations: string | null;
  strengths: string | null;
  needs: string | null;
  note: string | null;
  isNoteInternal: boolean;
  tools: ToolResult[];
  items: SectionItem[];
  ratingMeanings: RatingRange[];
  /** The wording of the scale for the `earlier` results. Null when no item has one. */
  earlierRatingMeanings: RatingRange[] | null;
  checklists: SectionChecklist[];
  skillAreas: SkillAreaPercentage[];
  /** The one in force for the diagnosis: a rating below it is a weak point. */
  weakPointLine: number;
  /** The skill area with the lowest percentage first. */
  defaultProposals: DefaultProposal[];
  canFill: boolean;
  canEditItems: boolean;
  canReturn: boolean;
  canAssign: boolean;
  canCompleteFromOutsideReport: boolean;
  canOpenOutsideReport: boolean;
  isHiddenFromGuardian: boolean;
  /** Sent back as `If-Match` with every change. */
  version: number;
}

export interface SectionAnswer {
  itemId: string;
  rating: number | null;
  value: number | null;
  /** `NotAssessed` needs a note. */
  answer: YesNoAnswer | null;
  note: string | null;
  isNoteInternal: boolean;
}

/** The whole form of a section. */
export interface SectionInput {
  observations: string | null;
  strengths: string | null;
  needs: string | null;
  note: string | null;
  isNoteInternal: boolean;
  tools: { toolId: string; appliedOn: string; scores: ToolScore[] }[];
  answers: SectionAnswer[];
}

/** A skill item that can be added to a section. */
export interface ItemOption {
  skillItemId: string;
  nameAr: string;
  nameEn: string;
  type: SkillItemType;
  skillArea: CatalogName;
}

/** A checklist that can be added to a section: of its discipline, and not on it yet. */
export interface ChecklistOption {
  checklistId: string;
  nameAr: string;
  nameEn: string;
  versionNumber: number;
  itemCount: number;
}

/** An unsigned section whose assignee has left the care team. */
export interface SectionToReassign {
  sectionId: string;
  educationalDiagnosisId: string;
  discipline: CatalogName;
  student: StudentRef;
  formerAssignee: PersonRef;
}

export const SECTION_TEXT_MAX = 8000;
export const SECTION_NOTE_MAX = 2000;
export const CENTRE_NAME_MAX = 200;
/** Of a returned section and of a cancelled diagnosis. */
export const REASON_MAX = 1000;
export const SCORE_TEXT_MAX = 100;
export const SCORES_MAX = 30;
export const PRIORITY_MAX = 999;
