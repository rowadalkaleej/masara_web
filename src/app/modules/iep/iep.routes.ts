import { Routes } from '@angular/router';
import { moduleTexts } from '@core';
import { unsavedChangesGuard } from '@shared';

const iepPage = () => import('./feature-iep/iep-page').then((c) => c.IepPage);

/**
 * Lazy entry point of the Iep module. Loaded by app.routes.ts only. No page has a guard to open it: no permission says who
 * reads an IEP, and the API refuses everyone else. The care team on the page of an IEP is a screen of Diagnosis, with its
 * texts.
 */
export const iepRoutes: Routes = [
  {
    path: '',
    ...moduleTexts('iep', 'diagnosis'),
    children: [
      {
        path: 'students/:studentId',
        loadComponent: () =>
          import('./feature-student-ieps/student-ieps').then((c) => c.StudentIeps),
      },
      {
        // Notification links.
        path: 'ieps/:id',
        canDeactivate: [unsavedChangesGuard],
        loadComponent: iepPage,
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
