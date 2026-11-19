import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';

/** Lazy entry point of the Organization module. Loaded by app.routes.ts only. */
export const organizationRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('organization')],
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./feature-home/organization-home').then((c) => c.OrganizationHome),
      },
    ],
  },
];
