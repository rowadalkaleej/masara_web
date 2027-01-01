import { Routes } from '@angular/router';
import { moduleTexts, permissionGuard } from '@core';

/**
 * The week of a child for their guardian, at `/my-children/:studentId/week`. Loaded by app.routes.ts only. Notifications link here.
 * The API decides whether the student is their child.
 */
export const myChildWeekRoutes: Routes = [
  {
    path: '',
    ...moduleTexts('iep'),
    canMatch: [permissionGuard('students.my_children.view')],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'iep.myChildWeek.title',
        loadComponent: () => import('./feature-my-iep/my-child-week').then((c) => c.MyChildWeek),
      },
    ],
  },
];
