import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import {
  AuthService,
  BranchContextService,
  FORBIDDEN_PATH,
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
        path: 'supervisor-appointments',
        // The dialog for the reason of a decline is one of Diagnosis.
        ...moduleTexts('identity', 'diagnosis'),
        // By the role, as in the API: no permission opens it.
        canMatch: [
          () =>
            inject(BranchContextService).holdsRole(['branch_manager']) ||
            inject(Router).parseUrl(FORBIDDEN_PATH),
        ],
        title: 'identity.appointments.title',
        loadComponent: () =>
          import('./feature-appointments/waiting-appointments').then((c) => c.WaitingAppointments),
      },
      {
        path: 'users',
        canMatch: [anyPermissionGuard(P.usersView, P.supervisorsAppoint)],
        children: [
          {
            path: '',
            title: 'identity.users.title',
            loadComponent: () => import('./feature-users/users-list').then((c) => c.UsersList),
          },
          {
            path: 'new',
            canMatch: [permissionGuard(P.usersCreate)],
            title: 'identity.users.createTitle',
            loadComponent: () => import('./feature-users/user-create').then((c) => c.UserCreate),
          },
          {
            // Without `identity.users.view` the API refuses the user's details: only their access is shown.
            path: ':userId',
            canMatch: [() => !inject(AuthService).hasPermission(P.usersView)],
            title: 'identity.access.title',
            loadComponent: () =>
              import('./feature-users/user-access-page').then((c) => c.UserAccessPage),
          },
          {
            path: ':userId',
            title: 'identity.users.singular',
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
            title: 'identity.roles.title',
            loadComponent: () => import('./feature-roles/roles-list').then((c) => c.RolesList),
          },
          {
            path: 'new',
            canMatch: [permissionGuard(P.rolesManage)],
            title: 'identity.roles.createTitle',
            loadComponent: () => import('./feature-roles/role-form').then((c) => c.RoleForm),
          },
          {
            path: ':roleId/edit',
            canMatch: [permissionGuard(P.rolesManage)],
            title: 'identity.roles.editTitle',
            loadComponent: () => import('./feature-roles/role-form').then((c) => c.RoleForm),
          },
          {
            path: ':roleId',
            canDeactivate: [unsavedChangesGuard],
            title: 'identity.roles.singular',
            loadComponent: () =>
              import('./feature-roles/role-details').then((c) => c.RoleDetailsPage),
          },
        ],
      },
      {
        path: 'security-activity',
        canMatch: [permissionGuard(P.securityEventsView)],
        title: 'identity.events.title',
        loadComponent: () =>
          import('./feature-security/security-activity').then((c) => c.SecurityActivity),
      },
    ],
  },
];
