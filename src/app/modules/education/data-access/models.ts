export type YearStatus = 'Planned' | 'Active' | 'Completed' | 'Archived';
export type TermKind = 'Regular' | 'Supplementary';
export type TermStatus = 'Planned' | 'Active' | 'Completed';

export interface AcademicYearItem {
  id: string;
  nameAr: string;
  nameEn: string;
  startDate: string;
  endDate: string;
  status: YearStatus;
}

export interface TermItem {
  id: string;
  academicYearId: string;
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

export type GroupStatus = 'Planned' | 'Active' | 'Closed';

/** What a group is called, by its id. */
export type GroupName = Pick<GroupItem, 'id' | 'nameAr' | 'nameEn'>;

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

/** An active user with the Specialist role in the branch. Someone who is a teacher too is on both lists. */
export interface SpecialistItem {
  userId: string;
  fullName: string;
  fullNameEn: string | null;
  email: string;
  employeeCode: string | null;
  specializations: TeacherRef[];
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

export type ResultLayout = 'TermAverages' | 'WeightedMarks' | 'MasteryLevels';

/**
 * A grade subject's scale (students plan S15, the same every year) and its term components. `resultLayout` is the
 * subject's own choice; `effectiveLayout` follows the subject, then the programme, then the grade (G4).
 */
export interface GradeSubjectScale {
  gradeSubjectId: string;
  gradeId: string;
  subjectId: string;
  programId: string | null;
  subjectCode: string;
  subjectNameAr: string;
  subjectNameEn: string;
  subjectSequence: number;
  maxMark: number;
  passMark: number;
  creditHours: number | null;
  weight: number | null;
  resultLayout: ResultLayout | null;
  effectiveLayout: ResultLayout;
  components: ScaleComponent[];
  version: number;
}

export interface ScaleComponent {
  id: string;
  termSequence: number;
  nameAr: string;
  nameEn: string;
  maxMark: number;
  sequence: number;
}

export interface GradeSubjectScaleInput {
  maxMark: number;
  passMark: number;
  creditHours: number | null;
  weight: number | null;
  resultLayout: ResultLayout | null;
  components: {
    id: string | null;
    termSequence: number;
    nameAr: string;
    nameEn: string;
    maxMark: number;
  }[];
}

// ---------------------------------------------------------------- Branch scheduling settings (masara_docs#92)

/** The days of the week as the API names them; the week starts on Sunday. */
export const WEEK_DAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];

export interface CalendarSettings {
  schoolDays: WeekDay[];
  /** Null until a Supervisor sets it. */
  schoolDayMinutes: number | null;
  /** Shared by the school days and the length: each save gives a new one. */
  version: number;
}

export interface RoomItem {
  id: string;
  name: string;
  isActive: boolean;
  version: number;
}

/** Dates are `yyyy-MM-dd`. The end date is included, and equals the start date for a single day. */
export interface DayOffItem {
  id: string;
  nameAr: string;
  nameEn: string;
  startDate: string;
  endDate: string;
}

/** `teacher` is the API's word: a specialist can be absent too. */
export interface AbsenceItem {
  id: string;
  teacherId: string;
  teacherName: string;
  teacherNameEn: string | null;
  startDate: string;
  endDate: string;
}

export interface AbsencePerson {
  id: string;
  fullName: string;
  fullNameEn: string | null;
}

/** A Day off of the whole branch or one person's absence. Without an end date it is the start date alone. */
export type TimeOffInput = { startDate: string; endDate?: string } & (
  { wholeBranch: true; nameAr: string; nameEn: string } | { teacherId: string }
);

/** A teacher or specialist with no specialization set. Someone who is both is a specialist here. */
export interface StaffWithoutSpecialization {
  userId: string;
  fullName: string;
  fullNameEn: string | null;
  employeeCode: string | null;
  isSpecialist: boolean;
}
