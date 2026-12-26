import {
  CatalogName,
  DiagnosisResult,
  EducationalDiagnosis,
  MedicalDiagnosisItem,
  MedicalFile,
  StudentFactsInput,
  StudentRef,
} from './models';
import {
  BilingualText,
  ProposedDecision,
  RatingRange,
  SectionChecklist,
  SectionDetails,
  SectionItem,
  SkillAreaPercentage,
} from './section-models';

/** DTOs of what a guardian reads of their own child's diagnosis. Nothing in them says that something is hidden. */

export type GuardianFile = Pick<
  MedicalFile,
  'id' | 'kind' | 'fileName' | 'contentType' | 'sizeBytes' | 'attachedAt'
>;

/** Without the staff's notes on the record. */
export interface GuardianMedicalDiagnosis extends Pick<
  MedicalDiagnosisItem,
  | 'id'
  | 'diagnosis'
  | 'category'
  | 'subtype'
  | 'severity'
  | 'diagnosedOn'
  | 'bodyType'
  | 'bodyName'
  | 'professionalName'
  | 'reportNumber'
  | 'reportDate'
  | 'recommendations'
  | 'state'
  | 'enteredAt'
> {
  files: GuardianFile[];
}

/** An approved educational diagnosis. Any other is not mentioned at all. */
export interface GuardianDiagnosisSummary extends Pick<EducationalDiagnosis, 'id' | 'purpose'> {
  approvedAt: string;
}

export interface GuardianDiagnosisPage {
  student: StudentRef;
  facts: StudentFactsInput;
  /** The newest first, like the educational diagnoses. */
  medicalDiagnoses: GuardianMedicalDiagnosis[];
  educationalDiagnoses: GuardianDiagnosisSummary[];
}

/** `note` is null for an internal note too. */
export interface GuardianSectionItem extends Pick<
  SectionItem,
  | 'id'
  | 'nameAr'
  | 'nameEn'
  | 'type'
  | 'skillArea'
  | 'unit'
  | 'target'
  | 'direction'
  | 'rating'
  | 'value'
  | 'answer'
  | 'note'
  | 'isWeakPoint'
> {
  decision: ProposedDecision | null;
  decisionNote: string | null;
}

export interface GuardianSection extends Pick<
  SectionDetails,
  'id' | 'strengths' | 'needs' | 'observations' | 'note' | 'tools'
> {
  discipline: CatalogName;
  items: GuardianSectionItem[];
  skillAreas: SkillAreaPercentage[];
  checklists: { name: BilingualText; sections: SectionChecklist['sections'] }[];
  ratingMeanings: RatingRange[];
}

/** An approved educational diagnosis with its sections, without staff names and without the review date. */
export interface GuardianDiagnosis
  extends
    Pick<EducationalDiagnosis, 'id' | 'purpose' | 'startedAt'>,
    Pick<DiagnosisResult, 'approvedAt' | 'category' | 'degree' | 'recommendations' | 'outcome'> {
  sections: GuardianSection[];
}
