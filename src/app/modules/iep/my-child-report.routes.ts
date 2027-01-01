import { Routes } from '@angular/router';
import { moduleTexts, permissionGuard } from '@core';

/**
 * A progress report for the guardians, at `/my-children/:studentId/reports/:reportId`. Loaded by app.routes.ts only. The API decides
 * whether the student is their child.
 */
export const myChildReportRoutes: Routes = [
  {
    path: '',
    ...moduleTexts('iep'),
    canMatch: [permissionGuard('students.my_children.view')],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'iep.report.title',
        loadComponent: () => import('./feature-report/my-report-page').then((c) => c.MyReportPage),
      },
      {
        path: 'print',
        title: 'iep.report.print.title',
        loadComponent: () =>
          import('./feature-print/report-print-page').then((c) => c.ReportPrintPage),
      },
    ],
  },
];
