// Shapes of `/api/v1/students` (students plan, backend.md). Dates are ISO `yyyy-MM-dd` strings.

export type Gender = 'Male' | 'Female';
export type IdType = 'NationalId' | 'Iqama' | 'Passport' | 'Other';
export type StudentStatus =
  'Applicant' | 'Active' | 'Suspended' | 'Withdrawn' | 'Transferred' | 'Graduated';
export type GuardianRelation =
  | 'Father'
  | 'Mother'
  | 'Grandfather'
  | 'Grandmother'
  | 'Uncle'
  | 'Aunt'
  | 'Brother'
  | 'Sister'
  | 'Other';
export type EnrolmentStatus = 'Enrolled' | 'Moved' | 'Withdrawn' | 'Completed';
export type ResultLayout = 'TermAverages' | 'WeightedMarks' | 'MasteryLevels';
export type ScoreStatus = 'Draft' | 'Submitted' | 'Approved';
export type YearOutcome = 'Passed' | 'PassedSecondSession' | 'Repeat';

export const STUDENT_STATUSES: StudentStatus[] = [
  'Applicant',
  'Active',
  'Suspended',
  'Withdrawn',
  'Transferred',
  'Graduated',
];
export const ID_TYPES: IdType[] = ['NationalId', 'Iqama', 'Passport', 'Other'];
export const RELATIONS: GuardianRelation[] = [
  'Father',
  'Mother',
  'Grandfather',
  'Grandmother',
  'Uncle',
  'Aunt',
  'Brother',
  'Sister',
  'Other',
];
export const LANGUAGES = ['Arabic', 'English', 'Other'] as const;
/** The student number is this prefix and the ID number (S18, F7). */
export const STUDENT_NUMBER_PREFIX = 'RA';
export const OUTCOMES: YearOutcome[] = ['Passed', 'PassedSecondSession', 'Repeat'];

export const SUSPENSION_REASON_MAX = 500;

/** A time in which the guardians are kept out through the student, whatever the status is. The reason is for the staff alone. */
export interface SuspensionItem {
  id: string;
  reason: string;
  suspendedAt: string;
  /** Null when nobody did, and when this person may not know who: then the flag is there. */
  suspendedByName: string | null;
  suspendedByNameEn: string | null;
  isSuspendedByHidden?: boolean;
  /** When it was lifted. Null while it stands. */
  endedAt: string | null;
  endedByName: string | null;
  endedByNameEn: string | null;
  isEndedByHidden?: boolean;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface FourPartName {
  first: string | null;
  father: string | null;
  grandfather: string | null;
  family: string | null;
}

/** The Saudi national address (S8). */
export interface Address {
  buildingNumber: string | null;
  street: string | null;
  district: string | null;
  city: string | null;
  postalCode: string | null;
  additionalNumber: string | null;
  shortCode: string | null;
  unitNumber: string | null;
}

export interface Passport {
  number: string | null;
  issuePlace: string | null;
  issueDate: string | null;
  expiryDate: string | null;
}

export interface SocialResearch {
  livesWith: string | null;
  siblingOrder: number | null;
  previousEnvironment: string | null;
  currentEnvironment: string | null;
  hasFriendsOfSameAge: boolean | null;
  leisureActivities: string[] | null;
  interestsAndHobbies: string | null;
  guardianObservations: string | null;
  socialWorkerObservations: string | null;
  researcherName: string | null;
  researchDate: string | null;
}

export interface Noor {
  username: string | null;
  educationOffice: string | null;
  studySystem: string | null;
  fileStatus: string | null;
  recordStatus: string | null;
}

export interface StudentInput {
  nameAr: FourPartName;
  nameEn: FourPartName;
  gender: Gender | null;
  nationalityId: string | null;
  idType: IdType | null;
  idNumber: string | null;
  idIssueDate: string | null;
  idExpiryDate: string | null;
  passport: Passport | null;
  dateOfBirth: string | null;
  birthCity: string | null;
  birthRegion: string | null;
  birthCountryId: string | null;
  primaryLanguage: string | null;
  primaryLanguageOther: string | null;
  race: string | null;
  mobile: string | null;
  homePhone: string | null;
  workPhone: string | null;
  email: string | null;
  poBox: string | null;
  address: Address | null;
  priorSchooling: string | null;
  social: SocialResearch | null;
  noor: Noor | null;
  notes: string | null;
}

export interface StudentListItem {
  id: string;
  studentNumber: string;
  branchId: string;
  fullNameAr: string;
  fullNameEn: string | null;
  gender: Gender;
  dateOfBirth: string;
  nationalityId: string;
  status: StudentStatus;
  hasPhoto: boolean;
  gradeId: string | null;
  gradeNameAr: string | null;
  gradeNameEn: string | null;
  groupId: string | null;
  groupNameAr: string | null;
  groupNameEn: string | null;
}

export interface PreviousSchoolInput {
  schoolName: string;
  location: string | null;
  curriculumType: string | null;
  licenceNumber: string | null;
  year: string | null;
  lastGrade: string | null;
  average: number | null;
}

export interface PreviousSchoolItem extends PreviousSchoolInput {
  id: string;
  sequence: number;
}

/** A student for a request that the API checks in the branch of the request, so that it goes by the branch of the student. */
export interface StudentInBranch {
  id: string;
  branchId: string;
}

export interface StudentDetails extends Omit<StudentInput, 'gender' | 'idType' | 'dateOfBirth'> {
  id: string;
  studentNumber: string;
  branchId: string;
  fullNameAr: string;
  fullNameEn: string | null;
  gender: Gender;
  idType: IdType;
  idNumber: string;
  dateOfBirth: string;
  hasPhoto: boolean;
  address: Address;
  passport: Passport;
  social: SocialResearch;
  noor: Noor;
  familyId: string | null;
  status: StudentStatus;
  /** Null while the student has not left, and when it is not known. */
  leftAt: string | null;
  previousSchools: PreviousSchoolItem[];
  createdAt: string;
  version: number;
}

export interface NamedItem {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface MasteryLevelItem extends NamedItem {
  minPercent: number;
}

export interface GeneralGradeItem extends NamedItem {
  minPercent: number;
  points: number;
}

// ---------------------------------------------------------------- parents and family (ST2)

/** Identity's shared person fields, as a parent carries them (S2). */
export interface PersonFields {
  firstNameAr: string | null;
  fatherNameAr: string | null;
  grandfatherNameAr: string | null;
  familyNameAr: string | null;
  firstNameEn: string | null;
  fatherNameEn: string | null;
  grandfatherNameEn: string | null;
  familyNameEn: string | null;
  nationalityId: string | null;
  idType: string | null;
  idIssueDate: string | null;
  idExpiryDate: string | null;
  employer: string | null;
  educationLevelId: string | null;
  alternatePhone: string | null;
  homePhone: string | null;
  workPhone: string | null;
  address: Address | null;
}

export interface ParentAccountInput {
  email: string | null;
  phone: string | null;
  preferredLanguage: string | null;
  gender: Gender | null;
  nationalId: string | null;
  occupation: string | null;
  person: PersonFields;
}

export interface ParentAccount {
  id: string;
  fullName: string;
  fullNameEn: string | null;
  email: string;
  phone: string | null;
  isActive: boolean;
  hasParentRole: boolean;
  invitationPending: boolean;
  gender: Gender | null;
  nationalId: string | null;
  occupation: string | null;
  person: PersonFields;
  version: number;
  preferredLanguage: string | null;
  /** The user also holds a staff role: no ID or personal fields, and the account is changed on the Users page. */
  isStaff?: boolean;
}

export interface GuardianLinkInput {
  relation: GuardianRelation;
  relationOther: string | null;
  kinshipDegree: number | null;
  hasAccess: boolean;
  isPrimary: boolean;
  isLegalGuardian: boolean;
  isEmergencyContact: boolean;
  livesWithStudent: boolean | null;
  isAlive: boolean;
  priority: number | null;
}

export interface GuardianItem extends Omit<GuardianLinkInput, 'kinshipDegree' | 'priority'> {
  userId: string;
  kinshipDegree: number;
  priority: number;
  parent: ParentAccount;
}

export interface ParentListItem {
  userId: string;
  fullName: string;
  fullNameEn: string | null;
  phone: string | null;
  email: string;
  isActive: boolean;
  hasParentRole: boolean;
  childrenCount: number;
}

export interface ParentChild {
  studentId: string;
  fullNameAr: string;
  fullNameEn: string | null;
  branchId: string;
  branchNameAr: string | null;
  branchNameEn: string | null;
  relation: GuardianRelation;
  isPrimary: boolean;
  hasAccess: boolean;
  isLimited: boolean;
  gradeNameAr: string | null;
  gradeNameEn: string | null;
}

export interface ParentDetails {
  parent: ParentAccount;
  children: ParentChild[];
}

/** What a family is called: the family name of its eldest child whom the reader may see, and its card number if it is known. */
export interface FamilyName {
  id: string;
  nameAr: string;
  nameEn: string | null;
  familyCardNumber: string | null;
}

export interface FamilyInput {
  familyCardNumber: string | null;
  headUserId: string | null;
  address: Address | null;
  membersCount: number | null;
  sonsCount: number | null;
  daughtersCount: number | null;
  housingType: string | null;
  incomeLevel: string | null;
  parentsRelated: boolean | null;
  parentsRelationText: string | null;
  hasFamilyProblems: boolean | null;
}

export interface FamilyMember {
  studentId: string;
  fullNameAr: string;
  fullNameEn: string | null;
  gender: Gender;
  branchId: string;
  branchNameAr: string | null;
  branchNameEn: string | null;
  isLimited: boolean;
  gradeNameAr: string | null;
  gradeNameEn: string | null;
}

export interface FamilyDetails extends FamilyInput {
  id: string;
  address: Address;
  members: FamilyMember[];
  version: number;
}

export interface SiblingItem {
  studentId: string;
  fullNameAr: string;
  fullNameEn: string | null;
  relation: 'Brother' | 'Sister';
  source: 'SameFamily' | 'Added';
  branchId: string;
  branchNameAr: string | null;
  branchNameEn: string | null;
  studentNumber: string | null;
  status: StudentStatus | null;
  isLimited: boolean;
  gradeNameAr: string | null;
  gradeNameEn: string | null;
}

export interface StudentRelations {
  guardians: GuardianItem[];
  family: FamilyDetails | null;
  siblings: SiblingItem[];
}

// ---------------------------------------------------------------- enrolment (ST3)

export interface EnrolmentItem {
  id: string;
  studentId: string;
  academicYearId: string;
  branchId: string;
  branchNameAr: string | null;
  branchNameEn: string | null;
  gradeId: string;
  gradeNameAr: string | null;
  gradeNameEn: string | null;
  groupId: string;
  groupNameAr: string | null;
  groupNameEn: string | null;
  programId: string | null;
  programNameAr: string | null;
  programNameEn: string | null;
  startTermId: string;
  startTermNameAr: string | null;
  startTermNameEn: string | null;
  endTermId: string | null;
  endTermNameAr: string | null;
  endTermNameEn: string | null;
  studySystem: string | null;
  status: EnrolmentStatus;
  version: number;
}

export interface EnrolmentInput {
  academicYearId: string | null;
  gradeId: string | null;
  groupId: string | null;
  programId: string | null;
  startTermId: string | null;
  studySystem: string | null;
}

export interface EnrolmentGroupOption {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  gradeId: string | null;
  programId: string | null;
  status: string;
  capacity: number;
  enrolled: number;
}

/** Education's calendar, read for pickers (years and their terms). */
export interface YearOption {
  id: string;
  nameAr: string;
  nameEn: string;
  status: 'Planned' | 'Active' | 'Completed' | 'Archived';
}

export interface TermOption {
  id: string;
  academicYearId: string;
  kind: 'Regular' | 'Supplementary';
  nameAr: string;
  nameEn: string;
  sequence: number;
  status: string;
}

export interface YearWithTerms extends YearOption {
  terms: TermOption[];
}

export interface GroupOption {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  academicYearId: string;
  gradeId: string | null;
  status: string;
}

// ---------------------------------------------------------------- scores and results (ST5)

export interface SheetComponent {
  id: string;
  termSequence: number;
  nameAr: string;
  nameEn: string;
  maxMark: number;
}

export interface SubjectScaleInfo {
  gradeSubjectId: string;
  subjectId: string;
  programId: string | null;
  subjectCode: string;
  subjectNameAr: string;
  subjectNameEn: string;
  maxMark: number;
  passMark: number;
  creditHours: number | null;
  weight: number | null;
  layout: ResultLayout;
  components: SheetComponent[];
}

export interface ScoreSheetSubject {
  scale: SubjectScaleInfo;
  canEnter: boolean;
}

export interface ScoreCell {
  componentId: string;
  mark: number | null;
  isAbsent: boolean;
  isExempt: boolean;
  status: ScoreStatus | null;
  publishedAt: string | null;
}

export interface LevelCell {
  masteryLevelId: string | null;
  status: ScoreStatus | null;
  publishedAt: string | null;
}

export interface ScoreSheetRow {
  enrolmentId: string;
  studentId: string;
  studentNumber: string;
  fullNameAr: string;
  fullNameEn: string | null;
  marks: ScoreCell[];
  level: LevelCell | null;
}

export interface ScoreSheet {
  groupId: string;
  termId: string;
  termSequence: number;
  period: number | null;
  scale: SubjectScaleInfo;
  components: SheetComponent[];
  canEnter: boolean;
  canApprove: boolean;
  yearOpen: boolean;
  rows: ScoreSheetRow[];
}

export interface ScoreEntry {
  enrolmentId: string;
  componentId: string | null;
  mark: number | null;
  isAbsent: boolean;
  isExempt: boolean;
  masteryLevelId: string | null;
}

export type ScoreSheetAction = 'Submit' | 'Approve' | 'Publish';

export interface ComponentMark {
  componentId: string;
  termSequence: number;
  nameAr: string;
  nameEn: string;
  maxMark: number;
  mark: number | null;
  isAbsent: boolean;
  isExempt: boolean;
  status: ScoreStatus | null;
  published: boolean;
}

export interface PeriodLevel {
  termId: string;
  termSequence: number;
  period: number;
  masteryLevelId: string | null;
  code: string | null;
  nameAr: string | null;
  nameEn: string | null;
  status: ScoreStatus;
  published: boolean;
}

export interface SubjectResult {
  gradeSubjectId: string;
  subjectCode: string;
  subjectNameAr: string;
  subjectNameEn: string;
  layout: ResultLayout;
  maxMark: number;
  passMark: number;
  creditHours: number | null;
  weight: number | null;
  marks: ComponentMark[];
  levels: PeriodLevel[];
  mark: number | null;
  percent: number | null;
  weightedMark: number | null;
  points: number | null;
  passed: boolean | null;
}

export interface GeneralGradeRef {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface YearCalculation {
  totalWeighted: number | null;
  average: number | null;
  gpa: number | null;
  generalGrade: GeneralGradeRef | null;
  allPassed: boolean;
  complete: boolean;
}

export interface YearResultItem {
  id: string;
  enrolmentId: string;
  conductMark: number | null;
  attendanceNote: string | null;
  totalWeighted: number | null;
  average: number | null;
  gpa: number | null;
  generalGrade: GeneralGradeRef | null;
  result: YearOutcome | null;
  session: number | null;
  generalNote: string | null;
  issuedOn: string | null;
  status: ScoreStatus;
  approvedAt: string | null;
  publishedAt: string | null;
  version: number;
}

export interface YearResultInput {
  conductMark: number | null;
  attendanceNote: string | null;
  result: YearOutcome | null;
  session: number | null;
  generalNote: string | null;
  issuedOn: string | null;
}

export interface TermRef {
  id: string;
  sequence: number;
  nameAr: string;
  nameEn: string;
}

export interface YearResults {
  academicYearId: string;
  enrolmentId: string;
  branchId: string;
  gradeId: string;
  gradeNameAr: string | null;
  gradeNameEn: string | null;
  terms: TermRef[];
  subjects: SubjectResult[];
  calculated: YearCalculation;
  result: YearResultItem | null;
}

// ---------------------------------------------------------------- parent area (ST4)

export interface MyChildItem {
  studentId: string;
  fullNameAr: string;
  fullNameEn: string | null;
  studentNumber: string;
  branchId: string;
  branchNameAr: string | null;
  branchNameEn: string | null;
  gradeNameAr: string | null;
  gradeNameEn: string | null;
  groupNameAr: string | null;
  groupNameEn: string | null;
  hasPhoto: boolean;
  relation: GuardianRelation;
}

/** `GET students/results/waiting`: so many year results of a group that are saved and not approved. */
export interface YearResultsWaiting {
  academicYearId: string;
  branchId: string;
  groupId: string;
  count: number;
}

/** One row of `GET students/results/groups/{groupId}`: the student and the group's year (review fix). */
export interface GroupResultRow {
  studentId: string;
  studentNumber: string;
  fullNameAr: string;
  fullNameEn: string | null;
  /** Null when the reader may not open the file. */
  status: StudentStatus | null;
  /** False for a student whose file belongs to another branch now, or whom the reader does not teach. */
  canOpenFile: boolean;
  year: YearResults;
}

export interface MyChildDetails {
  student: StudentDetails;
  guardians: GuardianItem[];
  siblings: {
    studentId: string;
    fullNameAr: string;
    fullNameEn: string | null;
    relation: string;
  }[];
  enrolments: EnrolmentItem[];
  /** The family record (S7), without the staff-only flag and member list; null when the child has none. */
  family: FamilyDetails | null;
}

export interface StudentIdCodeSent {
  phone: string;
}

/** The signed-in parent's own contact details (S7). The phone is the sign-in name and changes only with a code. */
export interface MyContact {
  email: string;
  emailConfirmed: boolean;
  phone: string | null;
  alternatePhone: string | null;
  homePhone: string | null;
  workPhone: string | null;
  address: Address;
}

export interface MyContactInput {
  email: string | null;
  alternatePhone: string | null;
  homePhone: string | null;
  workPhone: string | null;
  address: Address | null;
}
