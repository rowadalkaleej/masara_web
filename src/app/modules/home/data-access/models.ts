/** `GET students/home` (role dashboards A2). */
export interface StudentsHome {
  branches: HomeBranchStudents[];
  grades: HomeGradeStudents[];
  myStudents: number | null;
  teaching: HomeTeachingSheet[];
}

export interface HomeBranchStudents {
  branchId: string;
  active: number;
  applicants: number;
  sheetsToApprove: number | null;
  yearResultsToApprove: number | null;
}

export interface HomeGradeStudents {
  branchId: string;
  gradeId: string;
  gradeNameAr: string;
  gradeNameEn: string;
  students: number;
}

export interface HomeTeachingSheet {
  branchId: string;
  groupId: string | null;
  groupNameAr: string | null;
  groupNameEn: string | null;
  gradeId: string;
  gradeSubjectId: string;
  subjectNameAr: string;
  subjectNameEn: string;
  termId: string;
  termEndDate: string;
  students: number;
  entered: number;
}

/** `GET education/home` (A3). */
export interface EducationHome {
  academicYearId: string | null;
  branches: { branchId: string; groups: number | null; teachers: number | null }[];
}

/** `GET diagnosis/home` (A4). */
export interface DiagnosisHome {
  myOpenSections: number;
  myReturnedSections: number;
  careTeamStudents: number | null;
  toDecide: HomeEvaluationToDecide[];
  suspected: HomeSuspectedDiagnosis[];
  due: HomeDueRecord[];
  branches: { branchId: string; inProgress: number; submitted: number }[];
}

export interface HomeStudent {
  id: string;
  studentNumber: string;
  nameAr: string;
  nameEn: string | null;
  branchId: string;
}

export interface HomeEvaluationToDecide {
  evaluationId: string;
  student: HomeStudent;
  typeNameAr: string;
  typeNameEn: string;
  weakPoints: number;
  submittedAt: string;
}

export interface HomeSuspectedDiagnosis {
  recordId: string;
  student: HomeStudent;
  diagnosisNameAr: string;
  diagnosisNameEn: string;
  recordedAt: string;
}

export interface HomeDueRecord {
  recordId: string;
  student: HomeStudent;
  diagnosisNameAr: string;
  diagnosisNameEn: string;
  dueOn: string;
  reportExpires: boolean;
}

/** `GET organization/overview` (organization-wide users only). */
export interface OrganizationOverview {
  branchCount: number;
  activeBranchCount: number;
  userCount: number;
  branches: {
    id: string;
    code: string;
    nameAr: string;
    nameEn: string;
    city: string | null;
    isActive: boolean;
    managerName: string | null;
    userCount: number;
  }[];
}

/** `GET diagnosis/evaluations/my-tasks`: one open section assigned to the caller. */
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
  status: 'Open' | 'Submitted' | 'Returned';
  itemCount: number;
  answeredCount: number;
  startedAt: string;
}

/** `GET students/my-children`. */
export interface MyChild {
  studentId: string;
  fullNameAr: string;
  fullNameEn: string | null;
  studentNumber: string;
  branchName: string | null;
  gradeNameAr: string | null;
  gradeNameEn: string | null;
  groupNameAr: string | null;
  groupNameEn: string | null;
}

/** `GET diagnosis/my-children/{id}/questionnaires` (only what the home needs). */
export interface ChildQuestionnaire {
  evaluationId: string;
  studentId: string;
  typeNameAr: string;
  typeNameEn: string;
  open: boolean;
  startedAt: string;
}

/** `GET students/assigned`: a page of the teacher's students (only what the home needs). */
export interface AssignedStudent {
  id: string;
  studentNumber: string;
  fullNameAr: string;
  fullNameEn: string | null;
  gradeNameAr: string | null;
  gradeNameEn: string | null;
  groupNameAr?: string | null;
  groupNameEn?: string | null;
}

/** Everything the home page shows, each part null when the user has no permission for it or it failed. */
export interface HomeData {
  students: StudentsHome | null;
  education: EducationHome | null;
  diagnosis: DiagnosisHome | null;
  overview: OrganizationOverview | null;
  sections: EvaluationTask[];
  children: MyChild[];
  questionnaires: ChildQuestionnaire[];
  myStudents: AssignedStudent[];
}
