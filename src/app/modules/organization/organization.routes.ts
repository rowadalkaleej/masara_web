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
      {
        path: 'branches',
        canMatch: [permissionGuard(P.branchesView)],
        children: [
          {
            path: '',
            loadComponent: () =>
              import('./feature-branches/branches-list').then((c) => c.BranchesList),
          },
          {
            path: 'new',
            canMatch: [permissionGuard(P.branchesCreate)],
            loadComponent: () => import('./feature-branches/branch-form').then((c) => c.BranchForm),
          },
          {
            path: ':branchId/edit',
            canMatch: [permissionGuard(P.branchesUpdate)],
            loadComponent: () => import('./feature-branches/branch-form').then((c) => c.BranchForm),
          },
          {
            path: ':branchId',
            loadComponent: () =>
              import('./feature-branches/branch-details').then((c) => c.BranchDetails),
          },
        ],
      },
    ],
  },
];
