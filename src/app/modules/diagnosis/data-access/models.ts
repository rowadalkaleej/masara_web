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
  /** Filled only for Supervisors. */
  educationalDiagnosisId: string | null;
  canDecide: boolean;
}

export interface ReferralQuery {
  state: ReferralState | null;
  branchId: string | null;
  page: number;
  pageSize: number;
}

/** The "consent on file" record. It is optional: no step checks it. */
export interface Consent {
  /** `yyyy-MM-dd` */
  consentDate: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  recordedBy: PersonRef;
  recordedAt: string;
}

export interface EducationalDiagnosis {
  id: string;
  student: StudentRef;
  purpose: 'FirstDiagnosis';
  state: 'InProgress';
  referralId: string | null;
  startedBy: PersonRef;
  startedAt: string;
  consent: Consent | null;
  /** Null until a Supervisor chooses; true is final. */
  tellGuardian: boolean | null;
  tellGuardianBy: PersonRef | null;
  tellGuardianAt: string | null;
  /** Whether the reader may change it: Supervisors only. */
  canEdit: boolean;
  /** Sent back as `If-Match` with every change. */
  version: number;
}

/** An educational diagnosis in the list of a student's. */
export type EducationalDiagnosisSummary = Pick<
  EducationalDiagnosis,
  'id' | 'purpose' | 'state' | 'startedAt' | 'startedBy'
>;

export const REPORT_MAX = 4000;
export const DECLINE_REASON_MAX = 1000;
export const CONSENT_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const CONSENT_FILE_ACCEPT = '.pdf,.jpg,.jpeg,.png';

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
  canEdit: boolean;
  /** Whether the reader may add a medical diagnosis: Supervisors and care team specialists. */
  canAdd: boolean;
  facts: StudentFacts;
  /** The newest entered first. */
  medicalDiagnoses: MedicalDiagnosisItem[];
}

export const NOOR_CATEGORY_MAX = 200;
export const DISABILITY_CARD_NUMBER_MAX = 50;
export const REPORT_CODE_MAX = 100;
export const BODY_NAME_MAX = 200;
export const PROFESSIONAL_NAME_MAX = 200;
export const REPORT_NUMBER_MAX = 100;
export const RECOMMENDATIONS_MAX = 4000;
export const NOTES_MAX = 4000;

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
