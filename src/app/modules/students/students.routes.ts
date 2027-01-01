import { inject } from '@angular/core';
import { CanMatchFn, Router, Routes } from '@angular/router';
import {
  AuthService,
  FORBIDDEN_PATH,
  linkedBranchGuard,
  moduleTexts,
  permissionGuard,
} from '@core';
import { loadModuleLayout, unsavedChangesGuard } from '@shared';
import { ModuleNavGroup } from '@shared/definitions-ui';
import { SP } from './data-access/permissions';
import { erasureLeaveGuard } from './feature-erasure/erasure-leave.guard';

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
      {
        labelKey: 'students.erasure.title',
        route: '/students/erasure',
        anyOf: [SP.erasureRequest, SP.erasureDecide],
      },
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
    ...moduleTexts('students'),
    loadComponent: loadModuleLayout,
    data: { nav: NAV, titleKey: 'students.title' },
    children: [
      {
        path: '',
        pathMatch: 'full',
        canMatch: [anyPermission(...VIEW)],
        title: 'students.list.title',
        loadComponent: () => import('./feature-students/students-list').then((c) => c.StudentsList),
      },
      {
        path: 'new',
        canMatch: [permissionGuard(SP.studentsManage)],
        title: 'students.register.title',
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
            title: 'students.parents.title',
            loadComponent: () => import('./feature-parents/parents').then((c) => c.ParentsList),
          },
          {
            path: ':id',
            title: 'students.parents.singular',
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
        title: 'students.scores.title',
        loadComponent: () => import('./feature-scores/score-sheet').then((c) => c.ScoreSheetPage),
      },
      {
        // Opened from the home page, which counts them in every branch of the user.
        path: 'results',
        canMatch: [linkedBranchGuard],
        children: [
          {
            path: '',
            canMatch: [permissionGuard(SP.resultsApprove)],
            title: 'students.approval.title',
            loadComponent: () =>
              import('./feature-scores/results-approval').then((c) => c.ResultsApproval),
          },
        ],
      },
      {
        path: 'erasure',
        canMatch: [anyPermission(SP.erasureRequest, SP.erasureDecide)],
        canDeactivate: [erasureLeaveGuard],
        title: 'students.erasure.title',
        loadComponent: () => import('./feature-erasure/erasure-page').then((c) => c.ErasurePage),
      },
      {
        path: ':id',
        canMatch: [anyPermission(...VIEW)],
        canDeactivate: [unsavedChangesGuard],
        title: 'students.file.title',
        loadComponent: () => import('./feature-students/student-file').then((c) => c.StudentFile),
      },
    ],
  },
];

/** The Parent's area, at `/my-children` (S7), and the parent's own contact page at `/my-children/contact`. */
export const myChildrenRoutes: Routes = [
  {
    path: '',
    ...moduleTexts('students'),
    children: [
      {
        path: '',
        pathMatch: 'full',
        canMatch: [permissionGuard(SP.myChildrenView)],
        title: 'students.myChildren.title',
        loadComponent: () => import('./feature-my-children/my-children').then((c) => c.MyChildren),
      },
      {
        path: 'contact',
        canMatch: [permissionGuard(SP.myContactUpdate)],
        title: 'students.myContact.title',
        loadComponent: () =>
          import('./feature-my-children/my-contact').then((c) => c.MyContactPage),
      },
      {
        path: ':id',
        canMatch: [permissionGuard(SP.myChildrenView)],
        canDeactivate: [unsavedChangesGuard],
        title: 'students.file.title',
        loadComponent: () => import('./feature-my-children/my-children').then((c) => c.MyChild),
      },
    ],
  },
];
