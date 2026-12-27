import { Routes } from '@angular/router';
import { moduleTexts, permissionGuard } from '@core';
import { unsavedChangesGuard } from '@shared';
import { IP } from './data-access/permissions';
import { leaveSessionGuard } from './feature-session/leave-session.guard';

const iepPage = () => import('./feature-iep/iep-page').then((c) => c.IepPage);
const classView = () => import('./feature-class-view/class-view').then((c) => c.ClassView);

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
      {
        path: 'students/:studentId',
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./feature-student-ieps/student-ieps').then((c) => c.StudentIeps),
      },
      // For the teachers of the students' groups. Notifications link to the first, and the home page to the second.
      { path: 'students/:studentId/accommodations', loadComponent: classView },
      { path: 'accommodations', loadComponent: classView },
      {
        // The caller's own, and empty for who has none.
        path: 'sessions',
        loadComponent: () => import('./feature-my-sessions/my-sessions').then((c) => c.MySessions),
      },
      {
        path: 'sessions/:id',
        canDeactivate: [leaveSessionGuard],
        loadComponent: () => import('./feature-session/session-page').then((c) => c.SessionPage),
      },
      {
        path: 'class-schedule',
        canMatch: [permissionGuard(IP.classSchedulesManage)],
        loadComponent: () =>
          import('./feature-class-schedule/class-schedule-page').then((c) => c.ClassSchedulePage),
      },
      {
        // Notification links.
        path: 'ieps/:id',
        canDeactivate: [unsavedChangesGuard],
        loadComponent: iepPage,
      },
      {
        path: 'ieps/:id/print',
        loadComponent: () => import('./feature-print/iep-print-page').then((c) => c.IepPrintPage),
      },
      {
        path: 'ieps/:id/set-up',
        data: { setUp: true },
        canDeactivate: [unsavedChangesGuard],
        loadComponent: iepPage,
      },
    ],
  },
];
