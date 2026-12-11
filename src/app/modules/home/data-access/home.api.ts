import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { APP_CONFIG, AuthService, BranchContextService, silentErrors } from '@core';
import {
  AssignedStudent,
  ChildQuestionnaire,
  DiagnosisHome,
  EducationHome,
  EvaluationTask,
  HomeData,
  MyChild,
  OrganizationOverview,
  StudentsHome,
} from './models';
import { HP } from './permissions';

/**
 * Reads the parts of the home page (role dashboards W0). Every part is asked only when the user holds a permission
 * that can fill it, and a part that fails comes back empty, so one module being down never blanks the page.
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

  /** Staff home: the module parts, the organization overview, the caller's sections and students. */
  staff(): Observable<HomeData> {
    const has = (p: string) => this.auth.hasPermission(p);
    return forkJoin({
      students: this.get<StudentsHome | null>('/students/home', null),
      education: this.get<EducationHome | null>('/education/home', null),
      diagnosis: this.get<DiagnosisHome | null>('/diagnosis/home', null),
      overview: has(HP.branchesView)
        ? this.get<OrganizationOverview | null>('/organization/overview', null)
        : of(null),
      sections: this.auth.hasPermissionAny([
        HP.evaluationsFill,
        HP.evaluationsManage,
        HP.evaluationsApprove,
      ])
        ? this.get<EvaluationTask[]>('/diagnosis/evaluations/my-tasks', [])
        : of([]),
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
    }).pipe(map((parts) => ({ ...parts, children: [], questionnaires: [] })));
  }

  /** Parent home: the children and the questionnaires waiting for the parent. */
  parent(): Observable<HomeData> {
    return this.get<MyChild[]>('/students/my-children', []).pipe(
      switchMap((children) =>
        (children.length
          ? forkJoin(
              children.map((c) =>
                this.get<ChildQuestionnaire[]>(
                  `/diagnosis/my-children/${c.studentId}/questionnaires`,
                  [],
                ),
              ),
            )
          : of([] as ChildQuestionnaire[][])
        ).pipe(
          map((lists) => ({
            students: null,
            education: null,
            diagnosis: null,
            overview: null,
            sections: [],
            myStudents: [],
            children,
            questionnaires: lists.flat().filter((q) => q.open),
          })),
        ),
      ),
    );
  }
}
