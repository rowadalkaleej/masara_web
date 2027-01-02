/** `GET students/home` (role dashboards A2). */
export interface StudentsHome {
  branches: HomeBranchStudents[];
  grades: HomeGradeStudents[];
  myStudents: number | null;
  teaching: HomeTeachingSheet[];
  /** Where year results wait to be approved, the newest year first. Empty for who may not approve. */
  yearResultsWaiting: YearResultsWaiting[];
}

/** So many year results of a group that are saved and not approved. */
export interface YearResultsWaiting {
  academicYearId: string;
  yearNameAr: string;
  yearNameEn: string;
  branchId: string;
  groupId: string;
  groupNameAr: string;
  groupNameEn: string;
  count: number;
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
  /** In the branches where the caller is the Academic Coordinator. One without such people is left out. */
  withoutSpecialization: { branchId: string; count: number }[];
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
    managerNameEn: string | null;
    userCount: number;
  }[];
  /** Null for everyone but the two administrators. A deactivated branch is not in it. */
  supervision: {
    hasHeadSupervisor: boolean;
    branchIdsWithoutSupervisor: string[];
    /** Where the appointment of a Supervisor waits for the Branch Manager. The branch can be among those without one too. */
    branchIdsWithWaitingAppointment: string[];
  } | null;
}

/** `GET students/my-children`. */
export interface MyChild {
  studentId: string;
  fullNameAr: string;
  fullNameEn: string | null;
  studentNumber: string;
  branchNameAr: string | null;
  branchNameEn: string | null;
  gradeNameAr: string | null;
  gradeNameEn: string | null;
  groupNameAr: string | null;
  groupNameEn: string | null;
}

/** `GET diagnosis/my-children/parent-items-to-answer`: a child with items of the school that have no answer yet. */
export interface ParentItemsToAnswer {
  studentId: string;
  itemCount: number;
}

/** `GET conversations/activity-requests/to-do`: an activity request with activities that no guardian marked done yet. */
export interface ActivitiesToDo {
  conversationId: string;
  studentId: string;
  title: string;
  count: number;
}

/** `GET conversations/mine/unopened`: a conversation with a message, or a report that answers a request, that the
 * guardian has not read. Never its text. */
export interface UnopenedConversation {
  conversationId: string;
  studentId: string;
  /** False when only a report is new. */
  hasNewMessage: boolean;
}

/**
 * `GET iep/my-children/next-sessions`: the next session of a child in the approved week of today. Only of an IEP that shows the
 * guardian its sessions, so a child without one says nothing about why.
 */
export interface NextSession {
  studentId: string;
  day: string;
  service: { ar: string | null; en: string | null };
}

/** `GET iep/my-children/reports/unopened`: a published progress report that the guardian has not opened. */
export interface UnopenedReport {
  studentId: string;
  reportId: string;
  kind: 'OnDemand' | 'Term' | 'Final';
  /** It took the place of one that was published before. */
  isUpdated: boolean;
  firstDay: string;
  lastDay: string;
}

/** `GET iep/overview/reports-of-who-left`: a Draft of a progress report about a student who left the school. No overview has it. */
export interface ReportOfWhoLeft {
  reportId: string;
  /** Only of a Term report. */
  term: { name: { ar: string | null; en: string | null } } | null;
  /** From 2 on it is to take the place of a published one. */
  versionNumber: number;
  student: Pick<DiagnosisStudent, 'fullNameAr' | 'fullNameEn'>;
  firstDay: string;
  lastDay: string;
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

/** A student as the Diagnosis module names them. */
export interface DiagnosisStudent {
  id: string;
  studentNumber: string;
  fullNameAr: string;
  fullNameEn: string | null;
  status: string;
  branchId: string;
}

/** `GET diagnosis/care-team/uncovered`: a student whose care team misses a required specialization. */
export interface UncoveredCareTeam {
  student: DiagnosisStudent;
  /** How many required specializations nobody covers. */
  missingCount: number;
}

/** `GET identity/supervisor-appointments`: the appointment of a Supervisor that waits in a branch the caller manages (only what the home needs). */
export interface AppointmentToDecide {
  user: { fullName: string; fullNameEn: string | null };
  branch: { nameAr: string; nameEn: string };
}

/** `GET diagnosis/sections/mine`: a section the caller has to fill. Returned ones come first, then the oldest. */
export interface MySection {
  sectionId: string;
  educationalDiagnosisId: string;
  discipline: { id: string; code: string; nameAr: string; nameEn: string };
  student: DiagnosisStudent;
  state: 'Open' | 'Returned';
  returnReason: string | null;
  since: string;
}

/** `GET iep/pending-objectives/mine`: an objective the caller wrote in own words and a Supervisor rejected. */
export interface MyPendingObjective {
  objectiveId: string;
  iepId: string;
  /** In one language at least. */
  performance: { ar: string | null; en: string | null };
  student: Pick<DiagnosisStudent, 'id' | 'studentNumber' | 'fullNameAr' | 'fullNameEn'>;
  state: 'Rejected';
  /** Null when the system rejected it. */
  rejectReason: string | null;
  /** In its place then. */
  rejectCode: 'IepEnded' | null;
  since: string;
}

/** `GET diagnosis/care-team/my-students`: a page of the students whose care team the caller is on. */
export interface CareTeamStudents {
  items: { student: DiagnosisStudent; addedAt: string }[];
  totalCount: number;
}

/** `GET iep/accommodations/mine`: a student in the caller's groups who has accommodations (only what the home needs). */
export interface StudentInClass {
  /** The mark is null when the caller has seen it as it is. */
  accommodations: { mark: 'New' | 'Changed' | null }[];
}

/** `GET iep/sessions/mine/needing-action`: a page of the sessions that wait for the caller. Those whose day has passed come first, then the Drafts. */
export interface SessionsNeedingAction {
  items: {
    student: Pick<DiagnosisStudent, 'fullNameAr' | 'fullNameEn'>;
    session: {
      id: string;
      service: { nameAr: string; nameEn: string };
      number: number;
      total: number | null;
      /** `Planned`: its day has passed, and nobody said what became of it. */
      status: 'Planned' | 'Draft' | 'Incomplete';
    };
  }[];
  totalCount: number;
}

/** Something of `GET iep/attention-list/mine` that the caller has to look at: an objective that they are responsible for. */
export interface AttentionItem {
  /** `NoImprovement`, `NoSession` or `CheckDue`. More can come: the page shows those that it knows. */
  kind: string;
  student: Pick<DiagnosisStudent, 'fullNameAr' | 'fullNameEn'>;
  /** The day since which it waits. */
  since: string;
  /** The objective. */
  subjectId: string;
  /** What it says that the student does, in one language at least. */
  objective: { ar: string | null; en: string | null };
  iepId: string;
  /** The branch that the student is in. */
  branchId: string;
}

/** `GET iep/overview/branches`: a branch whose overview the caller opens, in numbers. The one with the most students waiting comes first. */
export interface OverviewBranch {
  branchId: string;
  nameAr: string;
  nameEn: string;
  /** False for whoever only reads the overview. */
  canDecide: boolean;
  /** Its special education students. */
  students: number;
  /** How many of them wait for a decision. */
  waitingForDecision: number;
  /** 0 since today. Null when nobody waits. */
  longestWaitDays: number | null;
  overdueConversations: number;
}

/** What waits in the catalog for the Head Supervisor. A number is null when it could not be read. */
export interface CatalogWork {
  /** Objectives in own words that wait to join it. */
  ownText: number | null;
  notReviewed: number | null;
}

/** What the home page shows. A part that the user cannot have is null, empty or zero, and so is one that is in `failed`. */
export interface HomeParts {
  students: StudentsHome | null;
  education: EducationHome | null;
  overview: OrganizationOverview | null;
  children: MyChild[];
  parentItemsToAnswer: ParentItemsToAnswer[];
  activitiesToDo: ActivitiesToDo[];
  unopenedReports: UnopenedReport[];
  unopenedConversations: UnopenedConversation[];
  /** One for a child at most. */
  nextSessions: NextSession[];
  /** How many conversations wait for a Supervisor, in the branch of `supervisedBranch`. Zero for whoever is the Supervisor of none. */
  waitingConversations: number;
  reportsOfWhoLeft: ReportOfWhoLeft[];
  /** Empty for whoever opens no overview. */
  overviewBranches: OverviewBranch[];
  myStudents: AssignedStudent[];
  uncoveredCareTeams: UncoveredCareTeam[];
  appointmentsToDecide: AppointmentToDecide[];
  mySections: MySection[];
  myPendingObjectives: MyPendingObjective[];
  careTeamStudents: CareTeamStudents;
  classAccommodations: StudentInClass[];
  /** `GET iep/sessions/mine`: with how many students the caller has sessions on an Active IEP. */
  sessionStudents: number;
  sessionsNeedingAction: SessionsNeedingAction;
  /** The one that waits longest comes first. Without those of a branch that the caller supervises: the overview has them. */
  worthALook: AttentionItem[];
}

export type HomePart = keyof HomeParts;

export interface HomeData extends HomeParts {
  /** The parts that could not be read, so that the page never says that there is nothing in them. This alone tells it. */
  failed: readonly HomePart[];
}
