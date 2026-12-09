import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { permissionGuard } from '@core';
import { NP } from './data-access/notifications.api';

/** Lazy entry point of the Notifications module: the user's own list, and the templates and delivery log. */
export const notificationsRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('notifications')],
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./feature/my-notifications').then((c) => c.MyNotificationsPage),
      },
      {
        path: 'templates',
        canMatch: [permissionGuard(NP.templatesManage)],
        loadComponent: () => import('./feature/templates').then((c) => c.TemplatesPage),
      },
      {
        path: 'deliveries',
        canMatch: [permissionGuard(NP.deliveriesView)],
        loadComponent: () => import('./feature/deliveries').then((c) => c.DeliveriesPage),
      },
    ],
  },
];
