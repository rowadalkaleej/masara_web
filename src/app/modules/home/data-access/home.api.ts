import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { REVIEWED_LISTS } from '@modules/catalog';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import {
  APP_CONFIG,
  AuthService,
  BranchContextService,
  CARE_TEAM_ROLES,
  MyBranch,
  silentErrors,
} from '@core';
import {
  ActivitiesToDo,
  AppointmentToDecide,
  AssignedStudent,
  CareTeamStudents,
  CatalogWork,
  EducationHome,
  HomeData,
  MyChild,
  MyPendingObjective,
  MySection,
  NextSession,
  OrganizationOverview,
  OverviewBranch,
  ParentItemsToAnswer,
  ReportOfWhoLeft,
  StudentInClass,
  StudentsHome,
  UncoveredCareTeam,
  UnopenedConversation,
  UnopenedReport,
  SessionsNeedingAction,
} from './models';
import { HP } from './permissions';

/** The care teams to complete and the appointments to decide are for the Branch Manager only, and no permission is theirs alone. */
const BRANCH_MANAGER = ['branch_manager'];

/** The accommodations in class are for who teaches a group. */
const TEACHER = ['teacher'];

/** The Supervisor of a branch, and not the Head Supervisor. */
const BRANCH_SUPERVISOR = 'branch_special_education_supervisor';

/** They read the overview of every branch. */
export const ORGANIZATION_ADMINISTRATOR = ['company_admin'];

export const HEAD_SUPERVISOR = ['special_education_supervisor'];
export const SUPERVISOR_ROLES = [BRANCH_SUPERVISOR, ...HEAD_SUPERVISOR];

/** Who only reads the overview of a branch, unless they have a role above too. */
const OVERVIEW_READERS = [...BRANCH_MANAGER, 'academic_coordinator', ...ORGANIZATION_ADMINISTRATOR];
/** Who opens it, to decide or to read. */
const OVERVIEW_ROLES = [...SUPERVISOR_ROLES, ...OVERVIEW_READERS];

/** Whether somebody has a role in this branch by which they read its overview, whatever else they are. */
export const readsOverview = (branch: MyBranch): boolean =>
  branch.roles.some(({ systemKey }) => !!systemKey && OVERVIEW_READERS.includes(systemKey));

const supervises = (branch: MyBranch) =>
  branch.roles.some((r) => r.systemKey === BRANCH_SUPERVISOR);

/** What is asked of the branches somebody works in (`BranchContextService`). */
export type WorkBranches = Pick<BranchContextService, 'holdsRole'> & {
  activeBranch: () => MyBranch | null;
  branches: () => readonly MyBranch[];
};

/**
 * The branch that a Supervisor works in: the active one when they supervise it, else the first one that they do. Null for everybody else,
 * also for a Head Supervisor who is the Supervisor of no branch.
 */
export function supervisedBranch(context: WorkBranches): MyBranch | null {
  const active = context.activeBranch();
  if (active && supervises(active)) return active;
  return context.branches().find((b) => b.isActive && supervises(b)) ?? null;
}

/** Who can write an objective in own words on an IEP: the care team, and the Supervisors. */
const OBJECTIVE_AUTHORS = [...CARE_TEAM_ROLES, ...SUPERVISOR_ROLES];

const NO_STUDENTS: CareTeamStudents = { items: [], totalCount: 0 };
const NO_SESSIONS: SessionsNeedingAction = { items: [], totalCount: 0 };
const NOTHING_TO_LOOK_AT: Pick<HomeData, 'worthALook'> = { worthALook: [] };
/** How many sessions have a task of their own. */
const MOST_SESSIONS = 5;

/**
 * Reads the parts of the home page (role dashboards W0). Every part is asked only when the user holds a permission
 * or role that can fill it, and a part that fails comes back empty, so one module being down never blanks the page.
 */
@Injectable({ providedIn: 'root' })
export class HomeApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly branch = inject(BranchContextService);
  private readonly base = `${inject(APP_CONFIG).apiBaseUrl}/v1`;

  private get<T>(path: string, fallback: T, params?: HttpParams): Observable<T> {
    return this.http
      .get<T>(`${this.base}${path}`, { context: silentErrors(), params })
      .pipe(catchError(() => of(fallback)));
  }

  /** The missing supervisors only for who may open the users, where one is appointed. */
  private readonly overview = (): Observable<OrganizationOverview | null> =>
    this.get<OrganizationOverview | null>('/organization/overview', null).pipe(
      map(
        (overview) =>
          overview && {
            ...overview,
            supervision: this.auth.hasPermissionAny([HP.usersView, HP.supervisorsAppoint])
              ? overview.supervision
              : null,
          },
      ),
    );

  /** Without the count of the active branch when its list may not be opened. The link to another branch switches first. */
  private readonly education = (): Observable<EducationHome | null> =>
    this.get<EducationHome | null>('/education/home', null).pipe(
      map(
        (education) =>
          education && {
            ...education,
            withoutSpecialization: (education.withoutSpecialization ?? []).filter(
              ({ branchId }) =>
                branchId !== this.branch.activeBranchId() ||
                this.auth.hasPermission([HP.educationView, HP.teachersView]),
            ),
          },
      ),
    );

  private readonly waitingConversations = (): Observable<number | null> => {
    const branch = supervisedBranch(this.branch);
    return branch
      ? this.get<{ count: number } | null>(
          `/conversations/branches/${branch.id}/inbox/waiting`,
          null,
        ).pipe(map((waiting) => waiting && waiting.count))
      : of(0);
  };

  /** Null when it could not be read. */
  private count(path: string, params: Record<string, string> = {}): Observable<number | null> {
    const query = new HttpParams({ fromObject: { ...params, page: 1, pageSize: 1 } });
    return this.get<{ totalCount: number } | null>(path, null, query).pipe(
      map((page) => page && page.totalCount),
    );
  }

  /** For the Head Supervisor. */
  catalogWork(): Observable<CatalogWork> {
    return forkJoin({
      ownText: this.count('/catalog/own-text'),
      notReviewed: forkJoin(
        REVIEWED_LISTS.map((list) => this.count(list, { review: 'needed' })),
      ).pipe(
        // With one missing the sum would be too low.
        map((counts) =>
          counts.reduce((sum, n) => (sum === null || n === null ? null : sum + n), 0),
        ),
      ),
    });
  }

  /** Staff home: the module parts, the organization overview and the caller's students. */
  staff(): Observable<HomeData> {
    const has = (p: string) => this.auth.hasPermission(p);
    const onCareTeams = this.branch.holdsRole(CARE_TEAM_ROLES);
    return forkJoin({
      students: this.get<StudentsHome | null>('/students/home', null),
      education: this.education(),
      overview: has(HP.branchesView) ? this.overview() : of(null),
      myStudents:
        has(HP.studentsViewAssigned) && !has(HP.studentsView) && this.branch.activeBranchId()
          ? this.get<{ items: AssignedStudent[] }>(
              '/students/assigned',
              { items: [] },
              new HttpParams()
                .set('branchId', this.branch.activeBranchId()!)
                .set('page', 1)
                .set('pageSize', 5),
            ).pipe(map((p) => p.items))
          : of([]),
      uncoveredCareTeams: this.branch.holdsRole(BRANCH_MANAGER)
        ? this.get<UncoveredCareTeam[]>('/diagnosis/care-team/uncovered', [])
        : of([]),
      appointmentsToDecide: this.branch.holdsRole(BRANCH_MANAGER)
        ? this.get<AppointmentToDecide[]>('/identity/supervisor-appointments', [])
        : of([]),
      mySections: onCareTeams ? this.get<MySection[]>('/diagnosis/sections/mine', []) : of([]),
      myPendingObjectives: this.branch.holdsRole(OBJECTIVE_AUTHORS)
        ? this.get<MyPendingObjective[]>('/iep/pending-objectives/mine', [])
        : of([]),
      careTeamStudents: onCareTeams
        ? this.get<CareTeamStudents>(
            '/diagnosis/care-team/my-students',
            NO_STUDENTS,
            new HttpParams().set('page', 1).set('pageSize', 5),
          )
        : of(NO_STUDENTS),
      classAccommodations: this.branch.holdsRole(TEACHER)
        ? this.get<StudentInClass[]>('/iep/accommodations/mine', [])
        : of([]),
      // Only their number: the page of the sessions has the rest.
      sessionStudents: onCareTeams
        ? this.get<{ totalCount: number }>(
            '/iep/sessions/mine',
            { totalCount: 0 },
            new HttpParams().set('page', 1).set('pageSize', 1),
          ).pipe(map((p) => p.totalCount))
        : of(0),
      sessionsNeedingAction: onCareTeams
        ? this.get<SessionsNeedingAction>(
            '/iep/sessions/mine/needing-action',
            NO_SESSIONS,
            new HttpParams().set('page', 1).set('pageSize', MOST_SESSIONS),
          )
        : of(NO_SESSIONS),
      // The Head Supervisor has all of them on the overviews.
      worthALook:
        onCareTeams && !this.branch.holdsRole(HEAD_SUPERVISOR)
          ? this.get('/iep/attention-list/mine', NOTHING_TO_LOOK_AT).pipe(
              map(({ worthALook }) => {
                const supervised = this.branch.branches().filter(supervises);
                return worthALook.filter((item) => !supervised.some((b) => b.id === item.branchId));
              }),
            )
          : of([]),
      overviewBranches: this.branch.holdsRole(OVERVIEW_ROLES)
        ? this.get<OverviewBranch[] | null>('/iep/overview/branches', null)
        : of([]),
      waitingConversations: this.waitingConversations(),
      reportsOfWhoLeft: this.branch.holdsRole(SUPERVISOR_ROLES)
        ? this.get<ReportOfWhoLeft[]>('/iep/overview/reports-of-who-left', [])
        : of([]),
    }).pipe(
      map((parts) => ({
        ...parts,
        children: [],
        parentItemsToAnswer: [],
        activitiesToDo: [],
        unopenedReports: [],
        unopenedConversations: [],
        nextSessions: [],
      })),
    );
  }

  /** Parent home: the children, what the school asked about them, what is new to read, and their next sessions. */
  parent(): Observable<HomeData> {
    return forkJoin({
      children: this.get<MyChild[]>('/students/my-children', []),
      parentItemsToAnswer: this.get<ParentItemsToAnswer[]>(
        '/diagnosis/my-children/parent-items-to-answer',
        [],
      ),
      activitiesToDo: this.get<ActivitiesToDo[]>('/conversations/activity-requests/to-do', []),
      unopenedReports: this.get<UnopenedReport[]>('/iep/my-children/reports/unopened', []),
      unopenedConversations: this.get<UnopenedConversation[]>('/conversations/mine/unopened', []),
      nextSessions: this.get<NextSession[]>('/iep/my-children/next-sessions', []),
    }).pipe(
      map((parts) => ({
        ...parts,
        students: null,
        education: null,
        overview: null,
        myStudents: [],
        uncoveredCareTeams: [],
        appointmentsToDecide: [],
        mySections: [],
        myPendingObjectives: [],
        careTeamStudents: NO_STUDENTS,
        classAccommodations: [],
        sessionStudents: 0,
        sessionsNeedingAction: NO_SESSIONS,
        worthALook: [],
        overviewBranches: [],
        reportsOfWhoLeft: [],
        waitingConversations: 0,
      })),
    );
  }
}
