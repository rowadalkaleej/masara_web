import { inject } from '@angular/core';
import { RedirectFunction, Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import {
  AuthService,
  BranchContextService,
  FORBIDDEN_PATH,
  permissionGuard,
  supervisorGuard,
  whenSupervisorKnown,
} from '@core';
import { loadModuleLayout, unsavedChangesGuard } from '@shared';
import { ModuleNavGroup } from '@shared/definitions-ui';
import { CARE_TEAM_ROLES, DP } from './data-access/permissions';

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
  {
    labelKey: 'diagnosis.sections.title',
    links: [
      {
        labelKey: 'diagnosis.sections.toReassign.title',
        route: '/diagnosis/sections/to-reassign',
        supervisors: true,
      },
    ],
  },
  {
    labelKey: 'diagnosis.careTeam.title',
    links: [
      {
        labelKey: 'diagnosis.myStudents.title',
        route: '/diagnosis/my-students',
        roles: CARE_TEAM_ROLES,
      },
    ],
  },
];

/** Supervisors start at the referrals to decide, senders at their own, other teachers and specialists at their students. */
const start: RedirectFunction = () => {
  const auth = inject(AuthService);
  const branches = inject(BranchContextService);
  return whenSupervisorKnown((yes) => {
    if (yes) return '/diagnosis/referrals/to-decide';
    if (auth.hasPermission(DP.referralsSend)) return '/diagnosis/referrals/mine';
    return branches.holdsRole(CARE_TEAM_ROLES) ? '/diagnosis/my-students' : FORBIDDEN_PATH;
  });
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
        // No guard: every reader of the student's diagnosis may open it, and the API refuses everyone else.
        path: 'educational-diagnoses/:id',
        loadComponent: () =>
          import('./feature-educational-diagnosis/educational-diagnosis-page').then(
            (c) => c.EducationalDiagnosisPage,
          ),
      },
      {
        path: 'educational-diagnoses/:id/review',
        canMatch: [supervisorGuard],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./feature-review/diagnosis-review-page').then((c) => c.DiagnosisReviewPage),
      },
      {
        path: 'sections/to-reassign',
        canMatch: [supervisorGuard],
        loadComponent: () =>
          import('./feature-section/sections-to-reassign').then((c) => c.SectionsToReassign),
      },
      {
        // Notification links. No guard to open it: every reader of the student's diagnosis may, and the API refuses
        // everyone else.
        path: 'sections/:id',
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./feature-section/section-page').then((c) => c.SectionPage),
      },
      {
        // No guard: the list is the caller's own, and empty for who is on no care team.
        path: 'my-students',
        loadComponent: () => import('./feature-care-team/my-students').then((c) => c.MyStudents),
      },
      {
        // No guard: no permission says who may read it, and the API refuses everyone else.
        path: 'students/:studentId',
        loadComponent: () =>
          import('./feature-student-diagnosis/student-diagnosis-page').then(
            (c) => c.StudentDiagnosisPageView,
          ),
      },
    ],
  },
];
