import { inject } from '@angular/core';
import { ResolveFn, Routes } from '@angular/router';
import { TranslocoService, provideTranslocoScope } from '@jsverse/transloco';
import { permissionGuard, portalGuard } from '@core';
import { catchError, of } from 'rxjs';
import { NP } from './data-access/notifications.api';

/**
 * Loads the module's texts before its page shows. Until they are there the `transloco` pipe answers with nothing, which
 * leaves buttons without a name. When they cannot be loaded the page opens all the same.
 */
const textsLoaded: ResolveFn<unknown> = () => {
  const transloco = inject(TranslocoService);
  return transloco
    .load(`notifications/${transloco.getActiveLang()}`)
    .pipe(catchError(() => of(null)));
};

/**
 * Lazy entry point of the Notifications module: the user's own list, and the templates and delivery log. The portal guard
 * is on a route above the permission guard, which then waits for it: the guards of one route all start at once.
 */
export const notificationsRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('notifications')],
    resolve: { texts: textsLoaded },
    children: [
      {
        path: '',
        pathMatch: 'full',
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
            loadComponent: () => import('./feature/deliveries').then((c) => c.DeliveriesPage),
          },
        ],
      },
    ],
  },
];
