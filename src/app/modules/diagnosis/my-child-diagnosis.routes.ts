import { Routes } from '@angular/router';
import { moduleTexts, permissionGuard } from '@core';
import { DP } from './data-access/permissions';

/**
 * What a guardian reads of their child's diagnosis, at `/my-children/:studentId/diagnosis`. Loaded by app.routes.ts only.
 * The API decides whether the student is their child.
 */
export const myChildDiagnosisRoutes: Routes = [
  {
    path: '',
    ...moduleTexts('diagnosis'),
    canMatch: [permissionGuard(DP.myChildrenView)],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'diagnosis.studentPage.title',
        loadComponent: () =>
          import('./feature-my-diagnosis/my-diagnosis-page').then((c) => c.MyDiagnosisPage),
      },
      {
        // Notification links, like the page above.
        path: ':id',
        title: 'diagnosis.educational.title',
        loadComponent: () =>
          import('./feature-my-diagnosis/my-educational-diagnosis-page').then(
            (c) => c.MyEducationalDiagnosisPage,
          ),
      },
    ],
  },
];
