import { inject } from '@angular/core';
import { CanMatchFn, Router, Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { AuthService, FORBIDDEN_PATH, permissionGuard } from '@core';
import { loadModuleLayout } from '@shared';
import { ModuleNavGroup } from '@shared/definitions-ui';
import { DP, READERS } from './data-access/permissions';
import { unsavedChangesGuard } from './ui/unsaved-changes.guard';

/** Matches when the user holds at least one of the permissions. */
function anyPermission(codes: readonly string[]): CanMatchFn {
  return () =>
    inject(AuthService).hasPermissionAny([...codes]) || inject(Router).parseUrl(FORBIDDEN_PATH);
}

const NAV: ModuleNavGroup[] = [
  {
    links: [
      { labelKey: 'diagnosis.categories.title', route: '/diagnosis/categories', anyOf: READERS },
      { labelKey: 'diagnosis.diagnoses.title', route: '/diagnosis/diagnoses', anyOf: READERS },
    ],
  },
];

/** Lazy entry point of the Diagnosis module (Diagnosis v2 step 1, frontend.md §2). Loaded by app.routes.ts only. */
export const diagnosisRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('diagnosis')],
    canMatch: [anyPermission(READERS)],
    loadComponent: loadModuleLayout,
    data: { nav: NAV, titleKey: 'diagnosis.title' },
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'categories' },
      {
        path: 'categories',
        loadComponent: () =>
          import('./feature-categories/categories-page').then((c) => c.CategoriesPage),
      },
      {
        path: 'diagnoses',
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('./feature-diagnoses/diagnoses-page').then((c) => c.DiagnosesPage),
          },
          {
            path: 'new',
            canMatch: [permissionGuard(DP.definitionsManage)],
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () =>
              import('./feature-diagnoses/diagnosis-form').then((c) => c.DiagnosisForm),
          },
          {
            path: ':id',
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () =>
              import('./feature-diagnoses/diagnosis-form').then((c) => c.DiagnosisForm),
          },
        ],
      },
    ],
  },
];
