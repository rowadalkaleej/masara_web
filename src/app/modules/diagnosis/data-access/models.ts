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
  /** Sent back as `If-Match` with every change. */
  version: number;
}

export const REPORT_MAX = 4000;
export const DECLINE_REASON_MAX = 1000;
export const CONSENT_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const CONSENT_FILE_ACCEPT = '.pdf,.jpg,.jpeg,.png';
