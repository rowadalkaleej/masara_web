import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { permissionGuard } from '@core';
import { P } from './data-access/permissions';

/** Lazy entry point of the Organization module. Loaded by app.routes.ts only. Every page checks its permission. */
export const organizationRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('organization')],
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./feature-home/organization-home').then((c) => c.OrganizationHome),
      },
      {
        path: 'company',
        canMatch: [permissionGuard(P.companyView)],
        loadComponent: () =>
          import('./feature-company/company-profile').then((c) => c.CompanyProfile),
      },
    ],
  },
];
