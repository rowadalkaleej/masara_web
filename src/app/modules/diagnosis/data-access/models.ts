/** Wire types of `/api/v1/diagnosis` (masara_api Diagnosis.Contracts). */

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface Named {
  nameAr: string;
  nameEn: string;
}

// ------------------------------------------------------------------ enumerations
export const RESPONDENTS = ['Staff', 'Parent', 'Both'] as const;
export type Respondent = (typeof RESPONDENTS)[number];

export const RECORD_STATUSES = [
  'Suspected',
  'UnderAssessment',
  'Confirmed',
  'RuledOut',
  'NoLongerApplies',
] as const;
export type RecordStatus = (typeof RECORD_STATUSES)[number];

export const SOURCE_TYPES = [
  'GovernmentHospital',
  'PrivateHospitalOrClinic',
  'DiagnosisCentre',
  'MinistryTeam',
  'SchoolTeam',
  'Abroad',
] as const;

export const CODE_SYSTEMS = ['ICD10', 'ICD11', 'DSM5TR', 'Other'] as const;
export const FIELD_KINDS = ['Number', 'Choice', 'MultiChoice', 'Text', 'Date', 'YesNo'] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];
export const PER_SIDES = ['Ear', 'Eye'] as const;
export const SIDES = ['Right', 'Left'] as const;
export const ATTACHMENT_KINDS = [
  'Report',
  'ScoreSheet',
  'Audiogram',
  'EyeReport',
  'GeneticTest',
  'Translation',
  'Other',
] as const;

export const EVALUATION_PURPOSES = ['Initial', 'Review', 'Other'] as const;
export type EvaluationPurpose = (typeof EVALUATION_PURPOSES)[number];
export type EvaluationStatus = 'InProgress' | 'Submitted' | 'Approved' | 'Cancelled';
export type SectionStatus = 'Open' | 'Submitted' | 'Returned';
export const RESULT_STATES = ['Scored', 'NotAssessed', 'NotApplicable'] as const;
export type ResultState = (typeof RESULT_STATES)[number];
export const DECISIONS = ['AddToIep', 'Monitor', 'NoAction'] as const;
export type Decision = (typeof DECISIONS)[number];
export const VISIBILITIES = ['None', 'Summary', 'SummaryAndPoints'] as const;
export type ParentVisibility = (typeof VISIBILITIES)[number];

// ------------------------------------------------------------------ catalogue
export interface CategoryInput {
  code: string;
  nameAr: string;
  nameEn: string;
  descriptionAr?: string | null;
  descriptionEn?: string | null;
  parentId?: string | null;
}

export interface CategoryItem extends Named {
  id: string;
  code: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  parentId: string | null;
  sequence: number;
  isActive: boolean;
  reviewedAt: string | null;
  diagnosisCount: number;
  version: number;
}

export interface CodeDto {
  system: string;
  code: string;
  systemOther?: string | null;
  labelAr?: string | null;
  labelEn?: string | null;
}

export interface SubtypeDto extends Named {
  id?: string | null;
  code: string;
  group?: string | null;
  multiple: boolean;
  isActive: boolean;
}

/** A band hint of a severity scale: the numbers from..to carry this name. */
export interface LevelDto extends Named {
  id?: string | null;
  code: string;
  from: number;
  to: number;
}

/** A severity scale is a number range (revision 2, Q3) with optional band hints. */
export interface SeverityScaleDto extends Named {
  id?: string | null;
  code: string;
  minValue: number;
  maxValue: number;
  levels: LevelDto[];
  perSide?: string | null;
  required: boolean;
  isActive: boolean;
}

export interface OptionDto extends Named {
  id?: string | null;
  code: string;
  isActive: boolean;
}

export interface ReportFieldDto extends Named {
  id?: string | null;
  code: string;
  kind: FieldKind;
  unit?: string | null;
  min?: number | null;
  max?: number | null;
  perSide?: string | null;
  required: boolean;
  isActive: boolean;
  options?: OptionDto[] | null;
}

export interface DiagnosisInput {
  code: string;
  nameAr: string;
  nameEn: string;
  categoryId: string;
  descriptionAr?: string | null;
  descriptionEn?: string | null;
  isFormal: boolean;
  isComposite: boolean;
  codes: CodeDto[];
  subtypes: SubtypeDto[];
  scales: SeverityScaleDto[];
  fields: ReportFieldDto[];
}

export interface DiagnosisListItem extends Named {
  id: string;
  code: string;
  categoryId: string;
  categoryNameAr: string;
  categoryNameEn: string;
  codes: CodeDto[];
  isActive: boolean;
  isFormal: boolean;
  reviewedAt: string | null;
  metricCount: number;
}

export interface DiagnosisDetails extends DiagnosisInput {
  id: string;
  categoryNameAr: string;
  categoryNameEn: string;
  isActive: boolean;
  reviewedAt: string | null;
  studentCount: number;
  version: number;
}

export interface DiagnosisLookupItem extends Named {
  id: string;
  code: string;
  categoryId: string;
  categoryNameAr: string;
  categoryNameEn: string;
  isActive: boolean;
}

export interface NamedItem extends Named {
  id: string;
  code: string;
}

// ------------------------------------------------------------------ lookups (revision 2)
export interface DisciplineItem extends Named {
  id: string;
  code: string;
  needsSubject: boolean;
  specializationId: string | null;
  sequence: number;
  isActive: boolean;
  inUse: boolean;
  version: number;
}

export interface DisciplineInput {
  code: string;
  nameAr: string;
  nameEn: string;
  needsSubject: boolean;
  specializationId?: string | null;
}

export interface EvaluationTypeItem extends Named {
  id: string;
  code: string;
  purpose: EvaluationPurpose;
  sequence: number;
  isActive: boolean;
  inUse: boolean;
  version: number;
}

export interface EvaluationTypeInput {
  code: string;
  nameAr: string;
  nameEn: string;
  purpose: EvaluationPurpose;
}

/** One number of the 0–10 rating and what it means. */
export interface RatingLevel {
  value: number;
  meaningAr: string;
  meaningEn: string;
}

export interface Rating {
  levels: RatingLevel[];
  weakBelow: number;
  /** The caller may change the school-wide default line (school-wide approve rights). */
  canSetDefault: boolean;
}

export const RATING_MIN = 0;
export const RATING_MAX = 10;

export interface DomainDisciplineItem {
  domainId: string;
  domainCode: string;
  domainNameAr: string;
  domainNameEn: string;
  disciplineId: string | null;
}

// ------------------------------------------------------------------ metrics
export interface MetricItem extends Named {
  id: string;
  diagnosisId: string | null;
  skillId: string;
  skillCode: string;
  headingId: string;
  headingNameAr: string;
  headingNameEn: string;
  domainId: string | null;
  domainCode: string | null;
  unit: string | null;
  disciplineId: string;
  disciplineCode: string;
  disciplineNameAr: string;
  disciplineNameEn: string;
  subjectId: string | null;
  respondent: Respondent;
  required: boolean;
  threshold: number | null;
  higherIsBetter: boolean;
  sequence: number;
  skillActive: boolean;
}

export interface NewMetricInput {
  nameAr: string;
  nameEn: string;
  observableBehaviorAr?: string | null;
  observableBehaviorEn?: string | null;
  headingId?: string | null;
  domainId?: string | null;
  newHeadingNameAr?: string | null;
  newHeadingNameEn?: string | null;
}

export interface MetricInput {
  skillId?: string | null;
  newMetric?: NewMetricInput | null;
  /** Left out: the domain's default discipline. */
  disciplineId?: string | null;
  subjectId?: string | null;
  respondent: Respondent;
  required: boolean;
  /** A quantity: its unit and target; both left out for an item rated 0–10. */
  unit?: string | null;
  threshold?: number | null;
  higherIsBetter: boolean;
}

export interface BankItem extends Named {
  skillId: string;
  code: string;
  headingId: string;
  headingNameAr: string;
  headingNameEn: string;
  domainId: string | null;
  domainCode: string | null;
  diagnosisIds: string[];
  inCore: boolean;
}

export interface HeadingOption extends Named {
  id: string;
  code: string;
  domainId: string | null;
}

export interface DomainOption extends NamedItem {
  disciplineId: string | null;
}

export interface DisciplineOption extends Named {
  id: string;
  code: string;
  needsSubject: boolean;
  isActive: boolean;
}

export interface MetricOptions {
  disciplines: DisciplineOption[];
  domains: DomainOption[];
  headings: HeadingOption[];
}

// ------------------------------------------------------------------ student records
export interface CareTeamMember {
  id: string;
  studentId: string;
  academicYearId: string;
  userId: string;
  userName: string | null;
  userEmail: string | null;
  disciplineId: string;
  disciplineCode: string;
  disciplineNameAr: string;
  disciplineNameEn: string;
  subjectId: string | null;
  role: string | null;
  createdAt: string;
}

export interface CareTeamInput {
  userId: string;
  disciplineId: string;
  subjectId?: string | null;
  role?: string | null;
  academicYearId?: string | null;
}

export interface CareTeamCandidate {
  userId: string;
  name: string;
  email: string | null;
}

export interface SeverityValue {
  scaleId: string;
  value: number;
  side?: string | null;
}

export interface FieldValue {
  fieldId: string;
  side?: string | null;
  number?: number | null;
  text?: string | null;
  date?: string | null;
  bool?: boolean | null;
  optionIds?: string[] | null;
}

export interface TestResult {
  instrument: string;
  date?: string | null;
  assessor?: string | null;
  result?: string | null;
  instrumentId?: string | null;
}

export interface StudentDiagnosisInput {
  diagnosisId: string;
  classificationSystem?: string | null;
  classificationCode?: string | null;
  diagnosedOn?: string | null;
  sourceType?: string | null;
  sourceName?: string | null;
  sourceCity?: string | null;
  professionalName?: string | null;
  professionalSpecialization?: string | null;
  professionalLicence?: string | null;
  reportNumber?: string | null;
  reportDate?: string | null;
  reportLanguage?: string | null;
  recommendations?: string | null;
  reevaluateOn?: string | null;
  reportValidUntil?: string | null;
  notes?: string | null;
  subtypeIds?: string[] | null;
  severities?: SeverityValue[] | null;
  values?: FieldValue[] | null;
  tests?: TestResult[] | null;
  partOfIds?: string[] | null;
  causedById?: string | null;
}

export interface AttachmentItem {
  id: string;
  kind: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  uploadedBy: string | null;
}

export interface StatusChange {
  from: string | null;
  to: string;
  reason: string | null;
  changedAt: string;
  changedBy: string | null;
}

export interface StudentDiagnosis {
  id: string;
  studentId: string;
  diagnosisId: string;
  diagnosisCode: string;
  diagnosisNameAr: string;
  diagnosisNameEn: string;
  categoryNameAr: string;
  categoryNameEn: string;
  status: RecordStatus;
  isPrimary: boolean;
  limited: boolean;
  severities: SeverityValue[];
  severityLabelsAr: string[];
  severityLabelsEn: string[];
  details: StudentDiagnosisInput | null;
  attachments: AttachmentItem[];
  history: StatusChange[];
  verifiedAt: string | null;
  verifiedBy: string | null;
  replacesId: string | null;
  createdAt: string;
  createdBy: string | null;
  version: number;
}

export interface DisabilityProfile {
  studentId: string;
  noorCategoryId: string | null;
  disabilityCardNumber: string | null;
  disabilityCardExpiry: string | null;
  familyHistory: boolean | null;
  familyHistoryRelation: string | null;
  chronicConditions: string | null;
  version: number;
}

export type DisabilityProfileInput = Omit<DisabilityProfile, 'studentId' | 'version'>;

export interface StudentRights {
  canView: boolean;
  limited: boolean;
  canManage: boolean;
  canSuggest: boolean;
  canVerify: boolean;
  canViewAttachments: boolean;
  canManageCareTeam: boolean;
  canViewEvaluations: boolean;
  canManageEvaluations: boolean;
  canFill: boolean;
  canApprove: boolean;
}

export interface DiagnosedStudent {
  studentId: string;
  studentNumber: string;
  studentNameAr: string;
  studentNameEn: string | null;
  studentDiagnosisId: string;
  diagnosisId: string;
  diagnosisNameAr: string;
  diagnosisNameEn: string;
  status: RecordStatus;
  isPrimary: boolean;
  diagnosedOn: string | null;
  reevaluateOn: string | null;
  reportValidUntil: string | null;
}

// ------------------------------------------------------------------ evaluations
export interface EvaluationListItem {
  id: string;
  studentId: string;
  typeId: string;
  typeNameAr: string;
  typeNameEn: string;
  purpose: EvaluationPurpose;
  status: EvaluationStatus;
  startedAt: string;
  startedBy: string | null;
  approvedAt: string | null;
  itemCount: number;
  weakCount: number;
  sectionCount: number;
  submittedSections: number;
}

export interface Answer {
  resultState: ResultState | null;
  /** 0–10 for a rated item. */
  score: number | null;
  number: number | null;
  note: string | null;
}

export interface AnswerInput extends Answer {
  itemId: string;
}

export interface EvaluationItem extends Named {
  id: string;
  sectionId: string;
  skillId: string;
  skillCode: string;
  observableBehaviorAr: string | null;
  observableBehaviorEn: string | null;
  headingId: string;
  headingNameAr: string;
  headingNameEn: string;
  domainId: string | null;
  /** Set for a quantity (number in this unit against the target); null for an item rated 0–10. */
  unit: string | null;
  threshold: number | null;
  higherIsBetter: boolean;
  respondent: Respondent;
  required: boolean;
  isCore: boolean;
  sourceDiagnosisIds: string[];
  staff: Answer | null;
  parent: Answer | null;
  parentAnsweredAt: string | null;
  isWeak: boolean;
  decision: Decision | null;
  priority: number | null;
  decisionNote: string | null;
  previousScore: number | null;
  previousNumber: number | null;
}

/** Average 0–10, percent of 10 and weak count of a domain, skill area or section. */
export interface ScoreSummary extends Named {
  id: string;
  rated: number;
  average: number | null;
  percent: number | null;
  weak: number;
}

export interface EvaluationSection {
  id: string;
  disciplineId: string;
  disciplineCode: string;
  disciplineNameAr: string;
  disciplineNameEn: string;
  needsSubject: boolean;
  subjectId: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  status: SectionStatus;
  strengths: string | null;
  weaknesses: string | null;
  returnReason: string | null;
  submittedAt: string | null;
  itemCount: number;
  answeredCount: number;
  canFill: boolean;
}

export interface EvaluationDetails {
  id: string;
  studentId: string;
  branchId: string;
  academicYearId: string | null;
  typeId: string;
  typeNameAr: string;
  typeNameEn: string;
  purpose: EvaluationPurpose;
  status: EvaluationStatus;
  previousEvaluationId: string | null;
  reason: string | null;
  summary: string | null;
  parentVisibility: ParentVisibility;
  parentQuestionnaireOpen: boolean;
  startedAt: string;
  startedBy: string | null;
  submittedAt: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
  /** The weak-point line: a staff score below it is a weak point. */
  weakBelow: number;
  /** The rating as it was when the evaluation started. */
  rating: RatingLevel[];
  sections: EvaluationSection[];
  items: EvaluationItem[];
  domains: ScoreSummary[];
  skillAreas: ScoreSummary[];
  sectionScores: ScoreSummary[];
  canManage: boolean;
  canApprove: boolean;
  version: number;
}

export interface DecisionInput {
  itemId: string;
  decision: Decision;
  priority: number | null;
  note: string | null;
}

export interface ComparisonRow extends Named {
  skillId: string;
  headingId: string;
  headingNameAr: string;
  headingNameEn: string;
  previousScore: number | null;
  previousNumber: number | null;
  previousAtMastery: boolean | null;
  score: number | null;
  number: number | null;
  atMastery: boolean | null;
}

export interface HeadingShare extends Named {
  headingId: string;
  items: number;
  previousAtMastery: number;
  atMastery: number;
  previousAverage: number | null;
  average: number | null;
}

export interface EvaluationComparison {
  evaluationId: string;
  previousEvaluationId: string | null;
  rows: ComparisonRow[];
  headings: HeadingShare[];
}

export interface EvaluationTask {
  evaluationId: string;
  sectionId: string;
  studentId: string;
  studentNumber: string;
  studentNameAr: string;
  studentNameEn: string | null;
  typeNameAr: string;
  typeNameEn: string;
  disciplineNameAr: string;
  disciplineNameEn: string;
  status: SectionStatus;
  itemCount: number;
  answeredCount: number;
  startedAt: string;
}

// ------------------------------------------------------------------ parents
export interface ChildDiagnosis extends Named {
  diagnosisId: string;
  isPrimary: boolean;
}

export interface QuestionnaireItem extends Named {
  itemId: string;
  observableBehaviorAr: string | null;
  observableBehaviorEn: string | null;
  headingNameAr: string;
  headingNameEn: string;
  unit: string | null;
  answer: Answer | null;
}

export interface Questionnaire {
  evaluationId: string;
  studentId: string;
  typeNameAr: string;
  typeNameEn: string;
  open: boolean;
  startedAt: string;
  rating: RatingLevel[];
  items: QuestionnaireItem[];
}

export interface SharedPoint extends Named {
  headingNameAr: string;
  headingNameEn: string;
  score: number | null;
  number: number | null;
  unit: string | null;
  decision: Decision;
}

export interface SharedEvaluation {
  evaluationId: string;
  typeNameAr: string;
  typeNameEn: string;
  approvedAt: string;
  visibility: ParentVisibility;
  summary: string | null;
  points: SharedPoint[];
}
