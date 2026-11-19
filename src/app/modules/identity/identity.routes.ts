import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { permissionGuard } from '@core';
import { P } from './data-access/permissions';
import { unsavedChangesGuard } from './ui/unsaved-changes.guard';

/** Lazy entry point of the Identity module. Loaded by app.routes.ts only. Every page checks its permission. */
export const identityRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('identity')],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'users' },
      {
        path: 'users',
        canMatch: [permissionGuard(P.usersView)],
        children: [
          {
            path: '',
            loadComponent: () => import('./feature-users/users-list').then((c) => c.UsersList),
          },
          {
            path: 'new',
            canMatch: [permissionGuard(P.usersCreate)],
            loadComponent: () => import('./feature-users/user-create').then((c) => c.UserCreate),
          },
          {
            path: ':userId',
            loadComponent: () =>
              import('./feature-users/user-details').then((c) => c.UserDetailsPage),
          },
        ],
      },
      {
        path: 'roles',
        canMatch: [permissionGuard(P.rolesView)],
        children: [
          {
            path: '',
            loadComponent: () => import('./feature-roles/roles-list').then((c) => c.RolesList),
          },
          {
            path: 'new',
            canMatch: [permissionGuard(P.rolesManage)],
            loadComponent: () => import('./feature-roles/role-form').then((c) => c.RoleForm),
          },
          {
            path: ':roleId/edit',
            canMatch: [permissionGuard(P.rolesManage)],
            loadComponent: () => import('./feature-roles/role-form').then((c) => c.RoleForm),
          },
          {
            path: ':roleId',
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () =>
              import('./feature-roles/role-details').then((c) => c.RoleDetailsPage),
          },
        ],
      },
      {
        path: 'security-activity',
        canMatch: [permissionGuard(P.securityEventsView)],
        loadComponent: () =>
          import('./feature-security/security-activity').then((c) => c.SecurityActivity),
      },
    ],
  },
];
