import { Routes } from '@angular/router';
import { moduleTexts, permissionGuard, portalGuard } from '@core';
import { unsavedChangesGuard } from '@shared';
import { NP } from './data-access/notifications.api';

/**
 * Lazy entry point of the Notifications module: the user's own list, and the templates and delivery log. The portal guard
 * is on a route above the permission guard, which then waits for it: the guards of one route all start at once.
 */
export const notificationsRoutes: Routes = [
  {
    path: '',
    ...moduleTexts('notifications'),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'notifications.title',
        loadComponent: () =>
          import('./feature/my-notifications').then((c) => c.MyNotificationsPage),
      },
      {
        path: 'templates',
        canMatch: [portalGuard('staff')],
        children: [
          {
            path: '',
            canMatch: [permissionGuard(NP.templatesManage)],
            canDeactivate: [unsavedChangesGuard],
            title: 'notifications.templates.title',
            loadComponent: () => import('./feature/templates').then((c) => c.TemplatesPage),
          },
        ],
      },
      {
        path: 'deliveries',
        canMatch: [portalGuard('staff')],
        children: [
          {
            path: '',
            canMatch: [permissionGuard(NP.deliveriesView)],
            title: 'notifications.deliveries.title',
            loadComponent: () => import('./feature/deliveries').then((c) => c.DeliveriesPage),
          },
        ],
      },
    ],
  },
];
