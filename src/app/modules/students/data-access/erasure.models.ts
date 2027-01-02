// Shapes of the erasure endpoints of `/api/v1/students`. A day is an ISO `yyyy-MM-dd` string.

/** The two parts of what is held of a student: the medical records, and the rest of the file. */
export type ErasurePart = 'Rest' | 'Medical';

export type ErasureAsker = 'Guardian' | 'Student' | 'FormerGuardian';
export const ERASURE_ASKERS: readonly ErasureAsker[] = ['Guardian', 'Student', 'FormerGuardian'];

export type ErasureRefusal =
  'StillEnrolled' | 'LawSetsPeriod' | 'CourtCase' | 'RepeatedWithoutCause' | 'UnusualEffort';
export const ERASURE_REFUSALS: readonly ErasureRefusal[] = [
  'StillEnrolled',
  'LawSetsPeriod',
  'CourtCase',
  'RepeatedWithoutCause',
  'UnusualEffort',
];

export type HoldReason = 'CourtCase' | 'Complaint';
export const HOLD_REASONS: readonly HoldReason[] = ['CourtCase', 'Complaint'];

/** `No` when telling was not chosen. */
export type Telling = 'No' | 'Waiting' | 'Sent' | 'Failed';

export interface ErasureRequestInput {
  askedBy: ErasureAsker;
  guardianUserId: string | null;
  name: string | null;
  relation: string | null;
  contact: string | null;
  guardianshipProof: string | null;
}

/** What is about the student is null once their row is gone; what names the person who asked goes with an erasure. */
export interface ErasureRequestItem {
  id: string;
  studentId: string;
  studentNameAr: string | null;
  studentNameEn: string | null;
  studentNumber: string | null;
  branchId: string | null;
  studentStatus: string | null;
  askedBy: ErasureAsker;
  name: string | null;
  /** A relation of the list, or one in own words. */
  relation: string | null;
  contact: string | null;
  guardianshipProof: string | null;
  recordedAt: string;
  /** Null when nobody did, and when this person may not know who: then the flag is there. */
  recordedByName: string | null;
  recordedByNameEn: string | null;
  isRecordedByHidden?: boolean;
  dueOn: string;
  /** Below zero when the time has passed; null once it is decided. */
  daysLeft: number | null;
  extension: {
    days: number;
    reason: string | null;
    at: string;
    byName: string | null;
    byNameEn: string | null;
    isByHidden?: boolean;
    telling: Telling;
  } | null;
  decision: {
    decision: 'Approved' | 'Refused';
    refusalReason: ErasureRefusal | null;
    note: string | null;
    at: string;
    byName: string | null;
    byNameEn: string | null;
    isByHidden?: boolean;
    telling: Telling;
  } | null;
}

export interface ErasurePreview {
  requestId: string;
  studentId: string;
  studentNameAr: string;
  studentNameEn: string | null;
  goes: ErasurePart[];
  stays: ErasurePart[];
  /** Null when the medical records go, and when nobody knows the day the student left. */
  medicalKeptUntil: string | null;
  medicalKeptBecause: string | null;
  /** When the last backup with the data expires, if it is erased today. */
  backupExpiresOn: string;
  isActive: boolean;
  isOnHold: boolean;
}

export interface Recipient {
  kind: 'Guardian' | 'OutsideCentre' | 'PrintedIep';
  name: string;
  /** Of somebody with an account who has one. */
  nameEn: string | null;
}

export interface ErasedStudent {
  studentId: string;
  parts: ErasurePart[];
  erasedAt: string;
  medicalKeptUntil: string | null;
  /** When the last backup with the data expires. */
  backupExpiresOn: string;
  /** Kept nowhere: the API says them once. */
  recipients: Recipient[];
}

export interface ErasureApproved {
  request: ErasureRequestItem;
  erased: ErasedStudent;
}

export interface ErasureHoldItem {
  id: string;
  studentId: string;
  studentNameAr: string;
  studentNameEn: string | null;
  studentNumber: string;
  branchId: string;
  studentStatus: string;
  reason: HoldReason;
  note: string | null;
  placedAt: string;
  placedByName: string | null;
  placedByNameEn: string | null;
}

interface KeptStudent {
  studentId: string;
  nameAr: string;
  nameEn: string | null;
  studentNumber: string;
  branchId: string;
  status: string;
}

export interface StudentWithoutDay extends KeptStudent {
  /** When they left, for one who applied again. No period counts from it. */
  lastLeftOn: string | null;
}

export interface EndedPeriodItem extends KeptStudent {
  leftOn: string | null;
  period: 'Rest' | 'Medical' | 'Applicant';
  /** The last day of that period. */
  endedOn: string;
  parts: ErasurePart[];
  hasOpenRequest: boolean;
}

export interface EndedPeriods {
  ended: EndedPeriodItem[];
  onHold: EndedPeriodItem[];
  withoutDay: StudentWithoutDay[];
}
