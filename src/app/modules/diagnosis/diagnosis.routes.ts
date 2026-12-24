import { inject } from '@angular/core';
import { RedirectFunction, Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import {
  AuthService,
  FORBIDDEN_PATH,
  SpecialEducationScopeService,
  isSupervisorScope,
  permissionGuard,
  supervisorGuard,
} from '@core';
import { loadModuleLayout } from '@shared';
import { ModuleNavGroup } from '@shared/definitions-ui';
import { DP } from './data-access/permissions';

const NAV: ModuleNavGroup[] = [
  {
    labelKey: 'diagnosis.nav.referrals',
    links: [
      {
        labelKey: 'diagnosis.referrals.toDecide.title',
        route: '/diagnosis/referrals/to-decide',
        supervisors: true,
      },
      {
        labelKey: 'diagnosis.referrals.mine.title',
        route: '/diagnosis/referrals/mine',
        anyOf: [DP.referralsSend],
      },
    ],
  },
];

/** Supervisors start at the referrals to decide, senders at their own. */
const start: RedirectFunction = async () => {
  const auth = inject(AuthService);
  if (isSupervisorScope(await inject(SpecialEducationScopeService).ensure())) {
    return '/diagnosis/referrals/to-decide';
  }
  return auth.hasPermission(DP.referralsSend) ? '/diagnosis/referrals/mine' : FORBIDDEN_PATH;
};

/** Lazy entry point of the Diagnosis module. Loaded by app.routes.ts only. */
export const diagnosisRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('diagnosis')],
    loadComponent: loadModuleLayout,
    data: { nav: NAV, titleKey: 'diagnosis.title' },
    children: [
      { path: '', pathMatch: 'full', redirectTo: start },
      { path: 'referrals', pathMatch: 'full', redirectTo: start },
      {
        path: 'referrals/to-decide',
        canMatch: [supervisorGuard],
        data: { mine: false },
        loadComponent: () =>
          import('./feature-referrals/referrals-list').then((c) => c.ReferralsList),
      },
      {
        path: 'referrals/mine',
        canMatch: [permissionGuard(DP.referralsSend)],
        data: { mine: true },
        loadComponent: () =>
          import('./feature-referrals/referrals-list').then((c) => c.ReferralsList),
      },
      {
        // Notification links. No guard: a sender keeps sight of a referral, and the API refuses everyone else.
        path: 'referrals/:id',
        loadComponent: () =>
          import('./feature-referrals/referral-page').then((c) => c.ReferralPage),
      },
      {
        path: 'educational-diagnoses/:id',
        canMatch: [supervisorGuard],
        loadComponent: () =>
          import('./feature-educational-diagnosis/educational-diagnosis-page').then(
            (c) => c.EducationalDiagnosisPage,
          ),
      },
    ],
  },
];
