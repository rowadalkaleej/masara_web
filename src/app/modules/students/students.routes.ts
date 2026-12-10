import { inject } from '@angular/core';
import { CanMatchFn, Router, Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { AuthService, FORBIDDEN_PATH, permissionGuard } from '@core';
import { loadModuleLayout } from '@shared';
import { ModuleNavGroup } from '@shared/definitions-ui';
import { SP } from './data-access/permissions';

/** Matches when the user holds at least one of the permissions (a teacher's `view_assigned` or a manager's `view`). */
function anyPermission(...codes: string[]): CanMatchFn {
  return () =>
    inject(AuthService).hasPermissionAny(codes) || inject(Router).parseUrl(FORBIDDEN_PATH);
}

const NAV: ModuleNavGroup[] = [
  {
    links: [
      {
        labelKey: 'students.list.title',
        route: '/students',
        exact: true,
        anyOf: [SP.studentsView, SP.studentsViewAssigned],
      },
      { labelKey: 'students.register.title', route: '/students/new', anyOf: [SP.studentsManage] },
      { labelKey: 'students.parents.title', route: '/students/parents', anyOf: [SP.parentsManage] },
    ],
  },
  {
    labelKey: 'students.nav.scores',
    links: [
      {
        labelKey: 'students.scores.title',
        route: '/students/scores',
        anyOf: [SP.scoresView, SP.scoresEnter, SP.scoresEnterAssigned, SP.resultsApprove],
      },
      {
        labelKey: 'students.approval.title',
        route: '/students/results',
        anyOf: [SP.resultsApprove],
      },
    ],
  },
];

const VIEW = [SP.studentsView, SP.studentsViewAssigned];

/** Lazy entry point of the Students module (students plan, frontend.md). Loaded by app.routes.ts only. */
export const studentsRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('students')],
    loadComponent: loadModuleLayout,
    data: { nav: NAV, titleKey: 'students.title' },
    children: [
      {
        path: '',
        pathMatch: 'full',
        canMatch: [anyPermission(...VIEW)],
        loadComponent: () => import('./feature-students/students-list').then((c) => c.StudentsList),
      },
      {
        path: 'new',
        canMatch: [permissionGuard(SP.studentsManage)],
        loadComponent: () =>
          import('./feature-students/register-student').then((c) => c.RegisterStudent),
      },
      {
        path: 'parents',
        canMatch: [permissionGuard(SP.parentsManage)],
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () => import('./feature-parents/parents').then((c) => c.ParentsList),
          },
          {
            path: ':id',
            loadComponent: () =>
              import('./feature-parents/parents').then((c) => c.ParentDetailsPage),
          },
        ],
      },
      {
        path: 'scores',
        canMatch: [
          anyPermission(SP.scoresView, SP.scoresEnter, SP.scoresEnterAssigned, SP.resultsApprove),
        ],
        loadComponent: () => import('./feature-scores/score-sheet').then((c) => c.ScoreSheetPage),
      },
      {
        path: 'results',
        canMatch: [permissionGuard(SP.resultsApprove)],
        loadComponent: () =>
          import('./feature-scores/results-approval').then((c) => c.ResultsApproval),
      },
      {
        path: ':id',
        canMatch: [anyPermission(...VIEW)],
        loadComponent: () => import('./feature-students/student-file').then((c) => c.StudentFile),
      },
    ],
  },
];

/** The Parent's area, at `/my-children` (S7), and the parent's own contact page at `/my-children/contact`. */
export const myChildrenRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('students')],
    children: [
      {
        path: '',
        pathMatch: 'full',
        canMatch: [permissionGuard(SP.myChildrenView)],
        loadComponent: () => import('./feature-my-children/my-children').then((c) => c.MyChildren),
      },
      {
        path: 'contact',
        canMatch: [permissionGuard(SP.myContactUpdate)],
        loadComponent: () =>
          import('./feature-my-children/my-contact').then((c) => c.MyContactPage),
      },
      {
        path: ':id',
        canMatch: [permissionGuard(SP.myChildrenView)],
        loadComponent: () => import('./feature-my-children/my-children').then((c) => c.MyChild),
      },
    ],
  },
];
