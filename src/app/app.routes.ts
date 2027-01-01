import { Routes } from '@angular/router';
import { authGuard, branchAvailableGuard, passwordChangeGuard, portalGuard } from '@core';

/**
 * Composition root for routing. Each business module is lazy-loaded from its own
 * `<module>.routes.ts`, so it ships as a separate bundle.
 *
 * A module whose pages all belong to one portal says so here: Angular waits for the guard of a route before it runs those
 * of the routes below, so they see the permissions of that portal. A module with pages of both decides page by page.
 */
export const routes: Routes = [
  {
    path: 'auth',
    loadChildren: () =>
      import('@modules/identity/identity-auth.routes').then((m) => m.identityAuthRoutes),
  },
  {
    path: '',
    // Lazy, so the sign-in page does not download the shell (sidebar, header, menus).
    loadComponent: () => import('@layout').then((m) => m.Shell),
    canMatch: [authGuard],
    canActivateChild: [passwordChangeGuard, branchAvailableGuard],
    children: [
      // Every signed-in user lands on their own home (role dashboards).
      { path: '', pathMatch: 'full', redirectTo: 'home' },
      {
        path: 'home',
        loadChildren: () => import('@modules/home/home.routes').then((m) => m.homeRoutes),
      },
      {
        path: 'identity',
        canMatch: [portalGuard('staff')],
        loadChildren: () =>
          import('@modules/identity/identity.routes').then((m) => m.identityRoutes),
      },
      {
        path: 'me',
        loadChildren: () =>
          import('@modules/identity/identity-me.routes').then((m) => m.identityMeRoutes),
      },
      {
        path: 'no-branch',
        title: 'noBranch.title',
        loadComponent: () => import('./pages/no-branch/no-branch').then((c) => c.NoBranch),
      },
      {
        path: 'unavailable',
        title: 'unavailable.title',
        loadComponent: () => import('./pages/unavailable/unavailable').then((c) => c.Unavailable),
      },
      {
        path: 'forbidden',
        title: 'forbidden.title',
        loadComponent: () => import('./pages/forbidden/forbidden').then((c) => c.Forbidden),
      },
      {
        path: 'organization',
        canMatch: [portalGuard('staff')],
        loadChildren: () =>
          import('@modules/organization/organization.routes').then((m) => m.organizationRoutes),
      },
      {
        path: 'configuration',
        canMatch: [portalGuard('staff')],
        loadChildren: () =>
          import('@modules/configuration/configuration.routes').then((m) => m.configurationRoutes),
      },
      {
        path: 'education',
        canMatch: [portalGuard('staff')],
        loadChildren: () =>
          import('@modules/education/education.routes').then((m) => m.educationRoutes),
      },
      {
        path: 'students',
        canMatch: [portalGuard('staff')],
        loadChildren: () =>
          import('@modules/students/students.routes').then((m) => m.studentsRoutes),
      },
      {
        // Before the pages of the Students module, whose address it continues.
        path: 'my-children/:studentId/diagnosis',
        canMatch: [portalGuard('guardian')],
        loadChildren: () =>
          import('@modules/diagnosis/my-child-diagnosis.routes').then(
            (m) => m.myChildDiagnosisRoutes,
          ),
      },
      {
        // The address in the messages about a report.
        path: 'my-children/:studentId/iep/reports/:reportId',
        redirectTo: 'my-children/:studentId/reports/:reportId',
      },
      {
        path: 'my-children/:studentId/iep',
        canMatch: [portalGuard('guardian')],
        loadChildren: () =>
          import('@modules/iep/my-child-iep.routes').then((m) => m.myChildIepRoutes),
      },
      {
        path: 'my-children/:studentId/week',
        canMatch: [portalGuard('guardian')],
        loadChildren: () =>
          import('@modules/iep/my-child-week.routes').then((m) => m.myChildWeekRoutes),
      },
      {
        path: 'my-children/:studentId/reports/:reportId',
        canMatch: [portalGuard('guardian')],
        loadChildren: () =>
          import('@modules/iep/my-child-report.routes').then((m) => m.myChildReportRoutes),
      },
      {
        path: 'my-children',
        canMatch: [portalGuard('guardian')],
        loadChildren: () =>
          import('@modules/students/students.routes').then((m) => m.myChildrenRoutes),
      },
      {
        path: 'diagnosis',
        canMatch: [portalGuard('staff')],
        loadChildren: () =>
          import('@modules/diagnosis/diagnosis.routes').then((m) => m.diagnosisRoutes),
      },
      {
        path: 'iep',
        canMatch: [portalGuard('staff')],
        loadChildren: () => import('@modules/iep/iep.routes').then((m) => m.iepRoutes),
      },
      {
        path: 'conversations',
        loadChildren: () =>
          import('@modules/conversations/conversations.routes').then((m) => m.conversationsRoutes),
      },
      {
        path: 'notifications',
        loadChildren: () =>
          import('@modules/notifications/notifications.routes').then((m) => m.notificationsRoutes),
      },
      {
        path: 'catalog',
        canMatch: [portalGuard('staff')],
        loadChildren: () => import('@modules/catalog/catalog.routes').then((m) => m.catalogRoutes),
      },
      {
        path: '**',
        title: 'notFound.title',
        loadComponent: () => import('./pages/not-found/not-found').then((c) => c.NotFound),
      },
    ],
  },
];
