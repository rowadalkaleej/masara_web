import { CareTeamCandidate, CatalogName, PersonRef, StudentRef } from './models';

/** DTOs of the diagnosis sections (`/api/v1/diagnosis/sections/...`). */

export type EducationalDiagnosisState = 'InProgress' | 'Submitted' | 'Cancelled';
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

/** A skill item on a section, with its wording as it was when it was put there. */
export interface SectionItem {
  id: string;
  skillItemId: string;
  nameAr: string;
  nameEn: string;
  type: SkillItemType;
  skillArea: CatalogName;
  unit: { ar: string; en: string } | null;
  target: number | null;
  direction: 'HigherIsBetter' | 'LowerIsBetter' | null;
  /** A whole number from 0 to 10. */
  rating: number | null;
  value: number | null;
  note: string | null;
  isNoteInternal: boolean;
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
  fileName: string;
  contentType: string;
  sizeBytes: number;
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
  canFill: boolean;
  canEditItems: boolean;
  canReturn: boolean;
  canAssign: boolean;
  canCompleteFromOutsideReport: boolean;
  canOpenOutsideReport: boolean;
  /** Sent back as `If-Match` with every change. */
  version: number;
}

export interface SectionAnswer {
  itemId: string;
  rating: number | null;
  value: number | null;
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
