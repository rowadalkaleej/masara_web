import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import {
  APP_CONFIG,
  AuthService,
  BranchContextService,
  CARE_TEAM_ROLES,
  silentErrors,
} from '@core';
import {
  ActivitiesToDo,
  AssignedStudent,
  CareTeamStudents,
  EducationHome,
  HomeData,
  MyChild,
  MyPendingObjective,
  MySection,
  NextSession,
  OrganizationOverview,
  ParentItemsToAnswer,
  ReportToPublish,
  StudentInClass,
  StudentsHome,
  UncoveredCareTeam,
  UnopenedConversation,
  UnopenedReport,
  SessionsNeedingAction,
} from './models';
import { HP } from './permissions';

/** The care teams to complete are for the Branch Manager only, and no permission is theirs alone. */
const BRANCH_MANAGER = ['branch_manager'];

/** The accommodations in class are for who teaches a group. */
const TEACHER = ['teacher'];

/** The Supervisor of a branch, and not the Head Supervisor. */
const BRANCH_SUPERVISOR = 'branch_special_education_supervisor';

export const SUPERVISOR_ROLES = [BRANCH_SUPERVISOR, 'special_education_supervisor'];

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

  /** Of the branch that the inbox shows. The API answers 404 to whoever is not its Supervisor. */
  private readonly waitingConversations = (): Observable<number> => {
    const active = this.branch.activeBranch();
    return active?.roles.some((r) => r.systemKey === BRANCH_SUPERVISOR)
      ? this.get(`/conversations/branches/${active.id}/inbox/waiting`, { count: 0 }).pipe(
          map(({ count }) => count),
        )
      : of(0);
  };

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
      // Not for a Supervisor, also when they are on a care team: their page keeps the work queue that it has.
      worthALook:
        onCareTeams && !this.branch.holdsRole(SUPERVISOR_ROLES)
          ? this.get('/iep/attention-list/mine', NOTHING_TO_LOOK_AT).pipe(
              map(({ worthALook }) => worthALook),
            )
          : of([]),
      reportsToPublish: this.branch.holdsRole(SUPERVISOR_ROLES)
        ? this.get<ReportToPublish[]>('/iep/reports/to-publish', [])
        : of([]),
      waitingConversations: this.waitingConversations(),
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
        mySections: [],
        myPendingObjectives: [],
        careTeamStudents: NO_STUDENTS,
        classAccommodations: [],
        sessionStudents: 0,
        sessionsNeedingAction: NO_SESSIONS,
        worthALook: [],
        reportsToPublish: [],
        waitingConversations: 0,
      })),
    );
  }
}
