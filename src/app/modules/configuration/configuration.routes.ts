import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { BranchContextService, moduleTexts, permissionGuard } from '@core';
import { P } from './data-access/permissions';

const settingsPage = () => import('./feature-settings/settings-page').then((c) => c.SettingsPage);

/** Lazy entry point of the Configuration module. Loaded by app.routes.ts only. Every page checks its permission. */
export const configurationRoutes: Routes = [
  {
    path: '',
    ...moduleTexts('configuration'),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'configuration.title',
        loadComponent: () =>
          import('./feature-home/configuration-home').then((c) => c.ConfigurationHome),
      },
      {
        path: 'settings/global',
        canMatch: [permissionGuard(P.settingsView)],
        title: 'configuration.screens.global.title',
        data: { level: 'global' },
        loadComponent: settingsPage,
      },
      {
        // The active branch's settings.
        path: 'settings/branch',
        pathMatch: 'full',
        redirectTo: () => {
          const id = inject(BranchContextService).activeBranchId();
          return id ? `/configuration/settings/branches/${id}` : '/configuration/settings/global';
        },
      },
      {
        path: 'settings/branches/:branchId',
        canMatch: [permissionGuard(P.settingsView)],
        title: 'configuration.screens.branch.title',
        data: { level: 'branch' },
        loadComponent: settingsPage,
      },
      {
        path: 'guardian-portal',
        canMatch: [permissionGuard(P.guardianPortalManage)],
        title: 'configuration.guardianPortal.title',
        loadComponent: () =>
          import('./feature-guardian-portal/guardian-portal-page').then(
            (c) => c.GuardianPortalPage,
          ),
      },
      {
        path: 'history',
        canMatch: [permissionGuard(P.historyView)],
        title: 'configuration.history.title',
        loadComponent: () =>
          import('./feature-history/settings-history').then((c) => c.SettingsHistory),
      },
    ],
  },
];
