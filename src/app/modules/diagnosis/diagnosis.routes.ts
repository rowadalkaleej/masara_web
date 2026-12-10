import { inject } from '@angular/core';
import { CanMatchFn, Router, Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { AuthService, FORBIDDEN_PATH, permissionGuard } from '@core';
import { loadModuleLayout } from '@shared';
import { ModuleNavGroup } from '@shared/definitions-ui';
import { CATALOGUE_READERS, DP, TAB_READERS, TASK_HOLDERS } from './data-access/permissions';

/** Matches when the user holds at least one of the permissions. */
function anyPermission(codes: readonly string[]): CanMatchFn {
  return () =>
    inject(AuthService).hasPermissionAny([...codes]) || inject(Router).parseUrl(FORBIDDEN_PATH);
}

/** Who may open the evaluation set-up page: catalogue readers and the supervisor who sets the weak line. */
const SETUP_READERS: readonly string[] = [...CATALOGUE_READERS, DP.evaluationsApprove];

const NAV: ModuleNavGroup[] = [
  {
    labelKey: 'diagnosis.nav.catalogue',
    links: [
      {
        labelKey: 'diagnosis.diagnoses.title',
        route: '/diagnosis/diagnoses',
        anyOf: CATALOGUE_READERS,
      },
      {
        labelKey: 'diagnosis.categories.title',
        route: '/diagnosis/categories',
        anyOf: CATALOGUE_READERS,
      },
      {
        labelKey: 'diagnosis.metrics.coreTitle',
        route: '/diagnosis/core-metrics',
        anyOf: CATALOGUE_READERS,
      },
      {
        labelKey: 'diagnosis.setup.title',
        route: '/diagnosis/evaluation-setup',
        anyOf: SETUP_READERS,
      },
      {
        labelKey: 'diagnosis.references.title',
        route: '/diagnosis/references',
        anyOf: CATALOGUE_READERS,
      },
    ],
  },
  {
    labelKey: 'diagnosis.nav.work',
    links: [
      { labelKey: 'diagnosis.tasks.title', route: '/diagnosis/tasks', anyOf: TASK_HOLDERS },
      { labelKey: 'diagnosis.reports.title', route: '/diagnosis/reports', anyOf: [DP.recordsView] },
    ],
  },
];

/** The first page of the module the user may open. */
const start = () => {
  const auth = inject(AuthService);
  if (auth.hasPermissionAny([...CATALOGUE_READERS])) return 'diagnoses';
  if (auth.hasPermissionAny([...TASK_HOLDERS])) return 'tasks';
  if (auth.hasPermission(DP.evaluationsApprove)) return 'evaluation-setup';
  if (auth.hasPermission(DP.recordsView)) return 'reports';
  return '/forbidden';
};

/** Lazy entry point of the Diagnosis module (diagnosis plan, W1–W8). Loaded by app.routes.ts only. */
export const diagnosisRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('diagnosis')],
    loadComponent: loadModuleLayout,
    data: { nav: NAV, titleKey: 'diagnosis.title' },
    children: [
      { path: '', pathMatch: 'full', redirectTo: start },
      {
        path: 'categories',
        canMatch: [anyPermission(CATALOGUE_READERS)],
        loadComponent: () =>
          import('./feature-definitions/categories').then((c) => c.DiagnosisCategories),
      },
      {
        path: 'diagnoses',
        canMatch: [anyPermission(CATALOGUE_READERS)],
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('./feature-definitions/diagnoses-list').then((c) => c.DiagnosesList),
          },
          {
            path: 'new',
            canMatch: [permissionGuard(DP.definitionsManage)],
            data: { id: 'new' },
            loadComponent: () =>
              import('./feature-definitions/diagnosis-editor').then((c) => c.DiagnosisEditor),
          },
          {
            path: ':id',
            loadComponent: () =>
              import('./feature-definitions/diagnosis-editor').then((c) => c.DiagnosisEditor),
          },
        ],
      },
      {
        path: 'core-metrics',
        canMatch: [anyPermission(CATALOGUE_READERS)],
        loadComponent: () =>
          import('./feature-definitions/core-metrics').then((c) => c.CoreMetrics),
      },
      {
        path: 'evaluation-setup',
        canMatch: [anyPermission(SETUP_READERS)],
        loadComponent: () =>
          import('./feature-definitions/evaluation-setup').then((c) => c.EvaluationSetup),
      },
      {
        path: 'references',
        canMatch: [anyPermission(CATALOGUE_READERS)],
        loadComponent: () =>
          import('./feature-definitions/reference-lists').then((c) => c.ReferenceLists),
      },
      {
        path: 'tasks',
        canMatch: [anyPermission(TASK_HOLDERS)],
        loadComponent: () => import('./feature-evaluations/my-tasks').then((c) => c.MyTasks),
      },
      {
        path: 'evaluations/:id',
        canMatch: [anyPermission(TAB_READERS)],
        loadComponent: () =>
          import('./feature-evaluations/evaluation-workspace').then((c) => c.EvaluationWorkspace),
      },
      {
        path: 'evaluations/:id/comparison',
        canMatch: [anyPermission(TAB_READERS)],
        loadComponent: () =>
          import('./feature-evaluations/comparison').then((c) => c.EvaluationComparisonPage),
      },
      {
        path: 'reports',
        canMatch: [permissionGuard(DP.recordsView)],
        loadComponent: () => import('./feature-reports/reports').then((c) => c.DiagnosisReports),
      },
    ],
  },
];
