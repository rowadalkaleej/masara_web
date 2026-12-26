import type {
  BilingualText,
  EducationalDiagnosisState,
  ItemOption,
  SectionState,
  SectionSummary,
} from './section-models';

/** DTOs of the Diagnosis API (`/api/v1/diagnosis/...`). */

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface StudentRef {
  id: string;
  studentNumber: string;
  fullNameAr: string;
  fullNameEn: string | null;
  status: string;
  branchId: string;
}

export interface PersonRef {
  id: string;
  fullName: string;
  fullNameEn: string | null;
}

export const REFERRAL_STATES = ['Submitted', 'Accepted', 'Declined'] as const;
export type ReferralState = (typeof REFERRAL_STATES)[number];

export interface Referral {
  id: string;
  student: StudentRef;
  report: string;
  state: ReferralState;
  sentBy: PersonRef;
  sentAt: string;
  decidedBy: PersonRef | null;
  decidedAt: string | null;
  declineReason: string | null;
  /** Also null for a sender who does not read the student's diagnosis. */
  educationalDiagnosisId: string | null;
  canDecide: boolean;
  /** The student has an approved diagnosis, so accepting starts a re-diagnosis from it. False once it is decided. */
  startsReDiagnosis: boolean;
}

export interface ReferralQuery {
  state: ReferralState | null;
  branchId: string | null;
  page: number;
  pageSize: number;
}

/** The "consent on file" record. It is optional: no step checks it. */
export interface Consent {
  id: string;
  /** `yyyy-MM-dd` */
  consentDate: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  recordedBy: PersonRef;
  recordedAt: string;
}

/** A consent that a later one replaced. */
export interface EarlierConsent {
  consent: Consent;
  replacedAt: string;
}

export interface EducationalDiagnosis {
  id: string;
  student: StudentRef;
  purpose: 'FirstDiagnosis' | 'ReDiagnosis';
  state: EducationalDiagnosisState;
  referralId: string | null;
  startedBy: PersonRef;
  startedAt: string;
  consent: Consent | null;
  /** The newest first. Null for a reader who is not a Supervisor: they see neither these nor who opened a consent file. */
  earlierConsents: EarlierConsent[] | null;
  /** Null until a Supervisor chooses; true is final. */
  tellGuardian: boolean | null;
  tellGuardianBy: PersonRef | null;
  tellGuardianAt: string | null;
  /** When the last section was signed; null while one is not. */
  submittedAt: string | null;
  cancelledBy: PersonRef | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  /** In the order they were picked. */
  sections: SectionSummary[];
  /** The one in force, from 0 to 10: a rating below it is a weak point. */
  weakPointLine: number;
  /** The line was changed for this diagnosis. Otherwise it is the school's. */
  isLineOverridden: boolean;
  /** Whether the reader may change it: Supervisors only, and nobody once it is approved or cancelled. */
  canEdit: boolean;
  /** Held back from the guardian, with its sections. Possible before approval too. */
  isHiddenFromGuardian: boolean;
  /** Hide it and its sections from the guardian, and show them again: Supervisors only. */
  canHide: boolean;
  /** Whether the reader may review and approve it now: Supervisors only, once every section is signed. */
  canApprove: boolean;
  /** Set at approval, and final. */
  result: DiagnosisResult | null;
  /** The approved diagnosis that a re-diagnosis was copied from. */
  previousDiagnosisId: string | null;
  /** For Supervisors while it is open. Null when there is nothing. */
  newlyLinked: NewlyLinked | null;
  /** Sent back as `If-Match` with every change. */
  version: number;
}

/** An educational diagnosis in the list of a student's. */
export type EducationalDiagnosisSummary = Pick<
  EducationalDiagnosis,
  'id' | 'purpose' | 'state' | 'startedAt' | 'startedBy'
>;

/** What the Current medical diagnoses added after an educational diagnosis started link to and it does not have yet. */
export interface NewlyLinked {
  medicalDiagnoses: { id: string; diagnosis: CatalogName; enteredAt: string }[];
  /** Not picked yet. */
  disciplines: CatalogName[];
  sections: NewlyLinkedSection[];
}

/** A section, with the linked skill items that are not on it. */
export interface NewlyLinkedSection {
  sectionId: string;
  discipline: CatalogName;
  state: SectionState;
  items: ItemOption[];
}

/** The degree the Supervisor records at approval. It is not the "severity as written" of an outside report. */
export const DEGREES = ['Mild', 'Moderate', 'Severe', 'Profound'] as const;
export type Degree = (typeof DEGREES)[number];

/** The eligibility outcome. */
export const OUTCOMES = ['Eligible', 'NotEligible', 'UnderObservation'] as const;
export type Outcome = (typeof OUTCOMES)[number];

/** What a Supervisor recorded when approving an educational diagnosis. */
export interface DiagnosisResult {
  category: CatalogName;
  degree: Degree | null;
  recommendations: string | null;
  outcome: Outcome;
  /** `yyyy-MM-dd`. Only with `UnderObservation`, and optional there. */
  reviewDate: string | null;
  approvedBy: PersonRef;
  approvedAt: string;
}

export const WEAK_POINT_LINE_MAX = 10;
export const REPORT_MAX = 4000;
export const DECLINE_REASON_MAX = 1000;
export const SCAN_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const SCAN_FILE_ACCEPT = '.pdf,.jpg,.jpeg,.png';

/** An entry of the special education catalog, with its names as they were when the record was entered. */
export interface CatalogName {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
}

/** A sub-type from the diagnosis's own list. */
export type Subtype = Omit<CatalogName, 'id'>;

/** "Severity as written" on the outside report. */
export const SEVERITIES = ['Mild', 'Moderate', 'Severe', 'Profound', 'NotStated'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const BODY_TYPES = [
  'GovernmentHospital',
  'PrivateHospitalOrClinic',
  'DiagnosisCentre',
  'MinistryAssessmentTeam',
  'SchoolTeam',
  'OutsideKingdom',
] as const;
export type BodyType = (typeof BODY_TYPES)[number];

/** What a medical diagnosis can say besides the diagnosis itself. None of it is required. Dates are `yyyy-MM-dd`. */
interface ReportDetails {
  severity: Severity | null;
  reportCode: string | null;
  diagnosedOn: string | null;
  bodyType: BodyType | null;
  bodyName: string | null;
  professionalName: string | null;
  reportNumber: string | null;
  reportDate: string | null;
  recommendations: string | null;
  notes: string | null;
}

export interface MedicalDiagnosisInput extends ReportDetails {
  diagnosisId: string;
  subtypeCode: string | null;
}

export type MedicalDiagnosisState = 'Current' | 'NoLongerApplies';

/** A medical diagnosis on file. It is never edited or deleted: a correction is a new record. */
export interface MedicalDiagnosisItem extends ReportDetails {
  id: string;
  diagnosis: CatalogName;
  category: CatalogName;
  subtype: Subtype | null;
  state: MedicalDiagnosisState;
  enteredBy: PersonRef;
  enteredAt: string;
  noLongerAppliesBy: PersonRef | null;
  noLongerAppliesAt: string | null;
  version: number;
  report: ReportStatus;
  /** `yyyy-MM-dd` */
  reportExpectedOn: string | null;
  /** The oldest first. Null for someone who may not list them. */
  files: MedicalFile[] | null;
  /** Held back from the guardian, with its files. */
  isHiddenFromGuardian: boolean;
}

export interface StudentFactsInput {
  noorCategory: string | null;
  disabilityCardNumber: string | null;
  /** `yyyy-MM-dd` */
  disabilityCardExpiry: string | null;
}

/** The facts kept once per student. */
export interface StudentFacts extends StudentFactsInput {
  updatedBy: PersonRef | null;
  updatedAt: string | null;
  /** Null while nothing has been saved. */
  version: number | null;
}

export interface StudentDiagnosisPage {
  student: StudentRef;
  /** Change the facts, mark a record "no longer applies" and say what is expected of a report. */
  canEdit: boolean;
  /** Add a medical diagnosis and attach files. */
  canAdd: boolean;
  canOpenFiles: boolean;
  /** See the uploads of a guardian that wait, open them and accept them. */
  canAcceptUploads: boolean;
  /** Hide a record or a file from the guardian, and show it again. */
  canHide: boolean;
  facts: StudentFacts;
  /** From the latest approved educational diagnosis. A medical diagnosis never sets it. */
  current: CurrentCategory | null;
  /** The newest entered first. */
  medicalDiagnoses: MedicalDiagnosisItem[];
  /** Null while the student has no approved educational diagnosis. */
  reDiagnosis: ReDiagnosis | null;
}

/** Whether a re-diagnosis can start, and the day the Supervisors asked to be reminded of one. */
export interface ReDiagnosis {
  /** For Supervisors only, and not while an educational diagnosis is open or once the student left. */
  canStart: boolean;
  /** `yyyy-MM-dd` */
  dueOn: string | null;
  setBy: PersonRef | null;
  setAt: string | null;
  /** Null while no date was ever set. */
  version: number | null;
}

/** What a re-diagnosis copies: the last approved diagnosis, with the checklists it used. */
export interface ReDiagnosisOptions {
  fromDiagnosisId: string;
  approvedAt: string;
  checklists: UsedChecklist[];
  /** One that is still open: no other can start before it is approved or cancelled. */
  openDiagnosisId: string | null;
  /** A section is hidden from the guardian. It stays hidden in the new diagnosis. */
  hasHiddenSections: boolean;
}

export interface UsedChecklist {
  checklistId: string;
  name: BilingualText;
  usedVersion: number;
  /** Null when the catalog has none that is newer. */
  newerVersion: number | null;
}

/** What a Supervisor can hide from the guardian. Hiding the outer one hides what is in it. */
export type HideableKind = 'record' | 'file' | 'diagnosis' | 'section';

/** The student's category and degree now. */
export interface CurrentCategory {
  category: CatalogName;
  degree: Degree | null;
  educationalDiagnosisId: string;
  approvedAt: string;
}

export const NOOR_CATEGORY_MAX = 200;
export const DISABILITY_CARD_NUMBER_MAX = 50;
export const REPORT_CODE_MAX = 100;
export const BODY_NAME_MAX = 200;
export const PROFESSIONAL_NAME_MAX = 200;
export const REPORT_NUMBER_MAX = 100;
export const RECOMMENDATIONS_MAX = 4000;
export const NOTES_MAX = 4000;

export const MEDICAL_FILE_KINDS = [
  'Report',
  'AssessmentReport',
  'ScoreSheet',
  'Audiogram',
  'EyeReport',
  'GeneticTest',
  'Translation',
  'Other',
] as const;
export type MedicalFileKind = (typeof MEDICAL_FILE_KINDS)[number];

/** A file attached to a medical diagnosis. It cannot be deleted. */
export interface MedicalFile {
  id: string;
  kind: MedicalFileKind;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  attachedBy: PersonRef;
  attachedAt: string;
  /** Where the file comes from when a guardian sent it. `attachedBy` is then who accepted it. */
  guardianUpload: AcceptedUpload | null;
  /** Held back by itself. A file of a hidden record is not seen either. */
  isHiddenFromGuardian: boolean;
}

/** `OnFile` once a file of kind `Report` is attached. A mark beside the state of the record, not a state. */
export type ReportStatus = 'Missing' | 'NotRequired' | 'OnFile';

/** What a Supervisor expects of a missing report: a date (`yyyy-MM-dd`), nothing at all, or neither of the two. */
export type ReportExpectation =
  { expectedOn: string | null; notRequired: false } | { expectedOn: null; notRequired: true };

/** One opening of a file, as the log has it. */
export interface MedicalFileOpening {
  openedBy: PersonRef;
  openedAt: string;
}

export const MEDICAL_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const MEDICAL_FILE_ACCEPT = '.pdf,.jpg,.jpeg,.png,.xlsx';

export interface CareTeamMember {
  user: PersonRef;
  specializations: CatalogName[];
  /** None of their specializations is among the required ones now. */
  isOutsideSpecialization: boolean;
  addedBy: PersonRef;
  addedAt: string;
}

export interface RequiredSpecialization {
  specialization: CatalogName;
  isCovered: boolean;
}

/** A student's care team, and what the reader may do with it. */
export interface CareTeamPage {
  student: StudentRef;
  canAddAnyone: boolean;
  /** May add staff who hold a required specialization, and nobody else unless `canAddAnyone`. */
  canAddMatching: boolean;
  canRemove: boolean;
  members: CareTeamMember[];
  requiredSpecializations: RequiredSpecialization[];
}

export interface CareTeamCandidate {
  user: PersonRef;
  specializations: CatalogName[];
  /** Holds a required specialization of the student. */
  matches: boolean;
}

/** The most candidates the API returns at once. */
export const CANDIDATES_MAX = 50;

/** A student whose care team the caller is on. */
export interface MyStudent {
  student: StudentRef;
  addedAt: string;
}

/** A medical report as the guardian who sent it sees it. It names nobody and no medical diagnosis. */
export interface GuardianUpload {
  id: string;
  fileName: string;
  sizeBytes: number;
  uploadedAt: string;
  state: 'Waiting' | 'Accepted';
  acceptedAt: string | null;
}

/** With the types too: a phone goes by them when it offers its camera and photos. */
export const REPORT_UPLOAD_ACCEPT = 'application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png';

/** A guardian's upload that waits for a Supervisor. It does not count yet. */
export interface WaitingUpload {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedBy: PersonRef;
  uploadedAt: string;
  version: number;
}

export interface AcceptedUpload {
  uploadedBy: PersonRef;
  uploadedAt: string;
  acceptedBy: PersonRef;
  acceptedAt: string;
}

/** Accepting makes the upload a file of one medical diagnosis: one the student has, or a new one. */
export type UploadAcceptance = { kind: MedicalFileKind } & (
  | { medicalDiagnosisId: string; newMedicalDiagnosis: null }
  | { medicalDiagnosisId: null; newMedicalDiagnosis: MedicalDiagnosisInput }
);
