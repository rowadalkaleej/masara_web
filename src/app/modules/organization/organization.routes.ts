import { Routes } from '@angular/router';
import { moduleTexts, permissionGuard } from '@core';
import { P } from './data-access/permissions';

/** Lazy entry point of the Organization module. Loaded by app.routes.ts only. Every page checks its permission. */
export const organizationRoutes: Routes = [
  {
    path: '',
    ...moduleTexts('organization'),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'organization.title',
        loadComponent: () =>
          import('./feature-home/organization-home').then((c) => c.OrganizationHome),
      },
      {
        path: 'branches',
        canMatch: [permissionGuard(P.branchesView)],
        children: [
          {
            path: '',
            title: 'organization.branches.title',
            loadComponent: () =>
              import('./feature-branches/branches-list').then((c) => c.BranchesList),
          },
          {
            path: 'new',
            canMatch: [permissionGuard(P.branchesCreate)],
            title: 'organization.branches.createTitle',
            loadComponent: () => import('./feature-branches/branch-form').then((c) => c.BranchForm),
          },
          {
            path: ':branchId/edit',
            canMatch: [permissionGuard(P.branchesUpdate)],
            title: 'organization.branches.editTitle',
            loadComponent: () => import('./feature-branches/branch-form').then((c) => c.BranchForm),
          },
          {
            path: ':branchId',
            title: 'organization.branches.singular',
            loadComponent: () =>
              import('./feature-branches/branch-details').then((c) => c.BranchDetails),
          },
        ],
      },
    ],
  },
];
