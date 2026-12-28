import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import {
  AuthService,
  anyPermissionGuard,
  linkedBranchGuard,
  moduleTexts,
  permissionGuard,
} from '@core';
import { unsavedChangesGuard } from '@shared';
import { P } from './data-access/permissions';

/** Lazy entry point of the Identity module. Loaded by app.routes.ts only. Every page checks its permission. */
export const identityRoutes: Routes = [
  {
    path: '',
    // The home page links here for the branch where a Supervisor is missing.
    canMatch: [linkedBranchGuard],
    ...moduleTexts('identity'),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'users' },
      {
        path: 'users',
        canMatch: [anyPermissionGuard(P.usersView, P.supervisorsAppoint)],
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
            // Without `identity.users.view` the API refuses the user's details: only their access is shown.
            path: ':userId',
            canMatch: [() => !inject(AuthService).hasPermission(P.usersView)],
            loadComponent: () =>
              import('./feature-users/user-access-page').then((c) => c.UserAccessPage),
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
