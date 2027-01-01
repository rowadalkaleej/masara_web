import { Routes } from '@angular/router';
import { moduleTexts, permissionGuard } from '@core';

/**
 * What a guardian reads of their child's IEP, at `/my-children/:studentId/iep`. Loaded by app.routes.ts only. Notifications link
 * here. The API decides whether the student is their child.
 */
export const myChildIepRoutes: Routes = [
  {
    path: '',
    ...moduleTexts('iep'),
    canMatch: [permissionGuard('students.my_children.view')],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'iep.myIep.title',
        loadComponent: () => import('./feature-my-iep/my-iep-page').then((c) => c.MyIepPage),
      },
    ],
  },
];
