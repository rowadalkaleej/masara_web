import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { BranchContextService, permissionGuard } from '@core';
import { P } from './data-access/permissions';

const settingsPage = () => import('./feature-settings/settings-page').then((c) => c.SettingsPage);

/** Lazy entry point of the Configuration module. Loaded by app.routes.ts only. Every page checks its permission. */
export const configurationRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('configuration')],
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./feature-home/configuration-home').then((c) => c.ConfigurationHome),
      },
      {
        path: 'settings/global',
        canMatch: [permissionGuard(P.updateGlobal)],
        data: { level: 'global' },
        loadComponent: settingsPage,
      },
      {
        path: 'settings/company',
        canMatch: [permissionGuard(P.settingsView)],
        data: { level: 'company' },
        loadComponent: settingsPage,
      },
      {
        // The active branch's settings.
        path: 'settings/branch',
        pathMatch: 'full',
        redirectTo: () => {
          const id = inject(BranchContextService).activeBranchId();
          return id ? `/configuration/settings/branches/${id}` : '/configuration/settings/company';
        },
      },
      {
        path: 'settings/branches/:branchId',
        canMatch: [permissionGuard(P.settingsView)],
        data: { level: 'branch' },
        loadComponent: settingsPage,
      },
      {
        path: 'history',
        canMatch: [permissionGuard(P.historyView)],
        loadComponent: () =>
          import('./feature-history/settings-history').then((c) => c.SettingsHistory),
      },
    ],
  },
];
