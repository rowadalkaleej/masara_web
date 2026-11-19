import { Routes } from '@angular/router';
import { Shell } from '@layout';

/**
 * Composition root for routing. Each business module is lazy-loaded from its own
 * `<module>.routes.ts`, so it ships as a separate bundle.
 */
export const routes: Routes = [
  {
    path: '',
    component: Shell,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'organization' },
      {
        path: 'identity',
        loadChildren: () =>
          import('@modules/identity/identity.routes').then((m) => m.identityRoutes),
      },
      {
        path: 'organization',
        loadChildren: () =>
          import('@modules/organization/organization.routes').then((m) => m.organizationRoutes),
      },
      {
        path: 'configuration',
        loadChildren: () =>
          import('@modules/configuration/configuration.routes').then((m) => m.configurationRoutes),
      },
      {
        path: '**',
        loadComponent: () => import('./pages/not-found/not-found').then((c) => c.NotFound),
      },
    ],
  },
];
