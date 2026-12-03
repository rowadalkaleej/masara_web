import { MatrixBranchColumn, MatrixSelection, SelectionStatus } from '@shared/definitions-ui';

export type YearStatus = 'Planned' | 'Active' | 'Completed' | 'Archived';
export type BranchYearStatus = 'Planned' | 'Current' | 'Closed';
export type TermKind = 'Regular' | 'Supplementary';
export type TermStatus = 'Planned' | 'Active' | 'Completed';

export interface AcademicYearItem {
  id: string;
  nameAr: string;
  nameEn: string;
  startDate: string;
  endDate: string;
  status: YearStatus;
  branchesCurrent: number;
  branchesClosed: number;
}

export interface TermItem {
  id: string;
  academicYearId: string;
  branchId: string | null;
  kind: TermKind;
  nameAr: string;
  nameEn: string;
  startDate: string;
  endDate: string;
  sequence: number;
  status: TermStatus;
  version: number;
}

export interface TermInput {
  kind: TermKind;
  nameAr: string;
  nameEn: string;
  startDate: string;
  endDate: string;
  sequence: number;
  status: TermStatus;
}

export interface AcademicYearDetails {
  id: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  startDate: string;
  endDate: string;
  status: YearStatus;
  terms: TermItem[];
  branches: {
    branchId: string;
    status: BranchYearStatus;
    startedAt: string | null;
    closedAt: string | null;
  }[];
  version: number;
}

export interface AcademicYearInput {
  nameAr: string;
  nameEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  startDate: string;
  endDate: string;
}

export interface BranchCalendarYear {
  academicYearId: string;
  nameAr: string;
  nameEn: string;
  startDate: string;
  endDate: string;
  yearStatus: YearStatus;
  branchStatus: BranchYearStatus;
  startedAt: string | null;
  closedAt: string | null;
  usesOwnTerms: boolean;
  terms: TermItem[];
}

export interface BranchCalendar {
  branchId: string;
  branchTermsAllowed: boolean;
  years: BranchCalendarYear[];
}

export type Requirement = 'Mandatory' | 'Elective';

export interface GradeSubjectItem {
  id: string;
  gradeId: string;
  subjectId: string;
  programId: string | null;
  requirement: Requirement;
  /** In the requested term when a term was given, else "still running". */
  isActive: boolean;
  periods: GradeSubjectPeriodItem[];
}

/** From `startTermId` (null: since before terms were tracked) until the term before `endTermId` (null: running). */
export interface GradeSubjectPeriodItem {
  id: string;
  startTermId: string | null;
  endTermId: string | null;
  requirement: Requirement;
}

export interface GradeSubjectTermItem {
  id: string;
  academicYearId: string;
  yearNameAr: string;
  yearNameEn: string;
  nameAr: string;
  nameEn: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export type OfferingKind = 'Stage' | 'Grade' | 'Subject' | 'Program';

export interface OfferingsMatrix {
  kind: OfferingKind;
  branches: MatrixBranchColumn[];
  cells: MatrixSelection[];
}

export interface OfferingInput {
  kind: OfferingKind;
  definitionId: string;
  academicYearId: string | null;
  status: SelectionStatus;
}

export interface OfferingItem {
  id: string;
  branchId: string;
  kind: OfferingKind;
  definitionId: string;
  academicYearId: string | null;
  status: SelectionStatus;
  definitionActive: boolean;
}

export type FacilityStatus = 'Active' | 'Unavailable' | 'Inactive';

export const ACCESSIBILITY_FEATURES = [
  'WheelchairAccess',
  'Elevator',
  'AccessibleRestroom',
  'SensoryFriendlyLighting',
  'SoundInsulation',
  'HearingLoop',
  'TactileSignage',
  'Other',
] as const;

export interface FacilityItem {
  id: string;
  branchId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  capacity: number;
  building: string | null;
  floor: string | null;
  room: string | null;
  status: FacilityStatus;
  unavailableUntil: string | null;
}

export interface FacilityInput {
  code?: string;
  nameAr: string;
  nameEn: string;
  capacity: number | null;
  building: string | null;
  floor: string | null;
  room: string | null;
  accessibilityFeatures: string[];
  accessibilityNotesAr: string | null;
  accessibilityNotesEn: string | null;
  equipmentAr: string | null;
  equipmentEn: string | null;
  descriptionAr: string | null;
  descriptionEn: string | null;
}

export interface FacilityDetails extends Omit<FacilityInput, 'code'> {
  id: string;
  branchId: string;
  code: string;
  capacity: number;
  status: FacilityStatus;
  unavailableFrom: string | null;
  unavailableUntil: string | null;
  unavailableReasonAr: string | null;
  unavailableReasonEn: string | null;
  groupsUsingAsDefault: number;
  createdAt: string;
  version: number;
}

export interface FacilityStatusInput {
  status: FacilityStatus;
  unavailableFrom?: string | null;
  unavailableUntil?: string | null;
  reasonAr?: string | null;
  reasonEn?: string | null;
}

export type GroupStatus = 'Planned' | 'Active' | 'Closed';

export interface GroupItem {
  id: string;
  branchId: string;
  academicYearId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  programId: string | null;
  stageId: string | null;
  gradeId: string | null;
  capacity: number;
  defaultFacilityId: string | null;
  status: GroupStatus;
}

export interface GroupInput {
  academicYearId: string | null;
  code?: string;
  nameAr: string;
  nameEn: string;
  programId: string | null;
  stageId: string | null;
  gradeId: string | null;
  domainIds: string[];
  ageMinMonths: number | null;
  ageMaxMonths: number | null;
  capacity: number | null;
  defaultFacilityId: string | null;
  descriptionAr: string | null;
  descriptionEn: string | null;
}

export interface GroupDetails extends Omit<GroupInput, 'code' | 'academicYearId'> {
  id: string;
  branchId: string;
  academicYearId: string;
  code: string;
  status: GroupStatus;
  warnings: string[];
  createdAt: string;
  version: number;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

// Teachers plan (WT2–WT4): teachers, teaching assignments and "My teaching".

/** A subject, grade or professional specialization a teacher links to. */
export interface TeacherRef {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
}

export interface TeacherItem {
  userId: string;
  fullName: string;
  fullNameEn: string | null;
  email: string;
  employeeCode: string | null;
  primarySubjectId: string | null;
  subjects: TeacherRef[];
  grades: TeacherRef[];
  runningAssignments: number;
}

export interface TeacherDetails {
  userId: string;
  fullName: string;
  fullNameEn: string | null;
  email: string;
  employeeCode: string | null;
  isActive: boolean;
  primarySubjectId: string | null;
  subjects: TeacherRef[];
  grades: TeacherRef[];
  specializations: TeacherRef[];
  branchIds: string[];
  temporaryPassword: string | null;
}

export interface TeacherOption {
  userId: string;
  fullName: string;
  fullNameEn: string | null;
  employeeCode: string | null;
  isSpecialized: boolean;
}

export interface TeacherSpecializationInput {
  subjectIds: string[];
  primarySubjectId: string | null;
  gradeIds: string[];
  specializationIds: string[];
}

export interface TeacherPersonInput {
  fullName: string;
  email: string;
  phoneNumber: string | null;
  preferredLanguage: string | null;
  fullNameEn: string | null;
  gender: 'Male' | 'Female' | null;
  employeeCode: string | null;
  nationalId: string | null;
  jobTitle: string | null;
  qualification: string | null;
  hireDate: string | null;
}

export interface CreateTeacherInput {
  person: TeacherPersonInput;
  specialization: TeacherSpecializationInput;
  otherBranchIds: string[];
  sendInvitation: boolean;
}

export type AssignmentKind = 'Subject' | 'ClassTeacher';
export type AssignmentRole = 'Lead' | 'CoTeacher';

export interface TeachingAssignmentItem {
  id: string;
  userId: string;
  teacherName: string;
  teacherNameEn: string | null;
  academicYearId: string;
  kind: AssignmentKind;
  gradeSubjectId: string | null;
  gradeId: string | null;
  subjectId: string | null;
  groupId: string | null;
  role: AssignmentRole;
  startTermId: string | null;
  endTermId: string | null;
  note: string | null;
  isRunning: boolean;
  version: number;
}

export interface TeachingAssignmentInput {
  userId: string;
  academicYearId: string;
  kind: AssignmentKind;
  gradeSubjectId: string | null;
  groupId: string | null;
  role: AssignmentRole;
  startTermId: string | null;
  endTermId: string | null;
  note: string | null;
}

export interface TeachingAssignmentSaved {
  assignment: TeachingAssignmentItem;
  warnings: string[];
}

export interface CoverageTeacher {
  assignmentId: string;
  userId: string;
  fullName: string;
  fullNameEn: string | null;
  stillTeacher: boolean;
}

export interface CoverageRow {
  kind: AssignmentKind;
  gradeSubjectId: string | null;
  gradeId: string | null;
  subjectId: string | null;
  groupId: string | null;
  lead: CoverageTeacher | null;
  coTeachers: CoverageTeacher[];
}

export interface TeachingCoverage {
  academicYearId: string;
  termId: string | null;
  unassigned: number;
  rows: CoverageRow[];
}

export interface CopyAssignmentsResult {
  created: number;
  skipped: { id: string; reason: string }[];
}

export interface MyTeaching {
  branchId: string;
  academicYearId: string | null;
  termId: string | null;
  subjects: TeacherRef[];
  grades: TeacherRef[];
  assignments: TeachingAssignmentItem[];
}
