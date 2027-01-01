import { inject } from '@angular/core';
import { CanMatchFn, RedirectFunction, Router, Routes } from '@angular/router';
import {
  AuthService,
  BranchContextService,
  CARE_TEAM_ROLES,
  linkedBranchGuard,
  moduleTexts,
  permissionGuard,
} from '@core';
import { unsavedChangesGuard } from '@shared';
import { IP } from './data-access/permissions';
import { leaveGroupGuard, leaveSessionGuard } from './feature-session/leave-session.guard';

const iepPage = () => import('./feature-iep/iep-page').then((c) => c.IepPage);
const classView = () => import('./feature-class-view/class-view').then((c) => c.ClassView);

/** The messages about the Class Schedule link to `/iep/sessions?week=`. The week has a page of its own. */
const weekOfMessage: CanMatchFn = () => {
  const router = inject(Router);
  const week = router.currentNavigation()?.extractedUrl.queryParams['week'];
  return !week || router.createUrlTree(['/iep/my-week'], { queryParams: { week } });
};

/** The first page of the module that the user has in the menu, else the home page. */
const start: RedirectFunction = () => {
  if (inject(BranchContextService).holdsRole(CARE_TEAM_ROLES)) return '/iep/today';
  return inject(AuthService).hasPermission(IP.classSchedulesManage)
    ? '/iep/class-schedule'
    : '/home';
};

/**
 * Lazy entry point of the Iep module. Loaded by app.routes.ts only. Only the Class Schedule has a guard to open it: no permission
 * says who reads an IEP, and the API refuses everyone else. The care team on the page of an IEP is a screen of Diagnosis, with its
 * texts.
 */
export const iepRoutes: Routes = [
  {
    path: '',
    ...moduleTexts('iep', 'diagnosis'),
    children: [
      { path: '', pathMatch: 'full', redirectTo: start },
      {
        path: 'students/:studentId',
        canDeactivate: [unsavedChangesGuard],
        title: 'iep.list.title',
        loadComponent: () =>
          import('./feature-student-ieps/student-ieps').then((c) => c.StudentIeps),
      },
      // For the teachers of the students' groups. Notifications link to the first, and the home page to the second.
      {
        path: 'students/:studentId/accommodations',
        title: 'iep.classView.title',
        loadComponent: classView,
      },
      { path: 'accommodations', title: 'iep.classView.title', loadComponent: classView },
      // The caller's own, and empty for who has none.
      {
        path: 'today',
        title: 'iep.today.title',
        loadComponent: () => import('./feature-today/today-page').then((c) => c.TodayPage),
      },
      {
        path: 'my-week',
        title: 'iep.myWeek.title',
        loadComponent: () => import('./feature-my-week/my-week').then((c) => c.MyWeek),
      },
      {
        path: 'sessions',
        pathMatch: 'full',
        canMatch: [weekOfMessage],
        title: 'iep.mySessions.title',
        loadComponent: () => import('./feature-my-sessions/my-sessions').then((c) => c.MySessions),
      },
      {
        path: 'sessions/:id',
        canDeactivate: [leaveSessionGuard],
        title: 'iep.record.title',
        loadComponent: () => import('./feature-session/session-page').then((c) => c.SessionPage),
      },
      {
        path: 'groups/:id',
        canDeactivate: [leaveGroupGuard],
        title: 'iep.group.session',
        loadComponent: () => import('./feature-session/group-page').then((c) => c.GroupPage),
      },
      {
        path: 'class-schedule',
        // The dialog for an absence or a day off is a screen of Education.
        ...moduleTexts('iep', 'education'),
        canMatch: [linkedBranchGuard],
        children: [
          {
            path: '',
            canMatch: [permissionGuard(IP.classSchedulesManage)],
            title: 'iep.classSchedule.title',
            loadComponent: () =>
              import('./feature-class-schedule/class-schedule-page').then(
                (c) => c.ClassSchedulePage,
              ),
          },
        ],
      },
      {
        // No guard: the staff role says who may open it, and the API refuses everyone else.
        path: 'overview/:branchId',
        title: 'iep.overview.title',
        loadComponent: () => import('./feature-overview/overview-page').then((c) => c.OverviewPage),
      },
      {
        // Notification links.
        path: 'ieps/:id',
        title: 'iep.title',
        canDeactivate: [unsavedChangesGuard],
        loadComponent: iepPage,
      },
      {
        path: 'reports/:id',
        canDeactivate: [unsavedChangesGuard],
        title: 'iep.report.title',
        loadComponent: () => import('./feature-report/report-page').then((c) => c.ReportPage),
      },
      {
        path: 'ieps/:id/print',
        title: 'iep.print.title',
        loadComponent: () => import('./feature-print/iep-print-page').then((c) => c.IepPrintPage),
      },
      {
        path: 'ieps/:id/set-up',
        title: 'iep.setUp.changeTitle',
        data: { setUp: true },
        canDeactivate: [unsavedChangesGuard],
        loadComponent: iepPage,
      },
    ],
  },
];
