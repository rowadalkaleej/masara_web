import { Routes } from '@angular/router';
import { authGuard, branchAvailableGuard, passwordChangeGuard } from '@core';

/**
 * Composition root for routing. Each business module is lazy-loaded from its own
 * `<module>.routes.ts`, so it ships as a separate bundle.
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
    canActivate: [authGuard],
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
        loadComponent: () => import('./pages/no-branch/no-branch').then((c) => c.NoBranch),
      },
      {
        path: 'unavailable',
        loadComponent: () => import('./pages/unavailable/unavailable').then((c) => c.Unavailable),
      },
      {
        path: 'forbidden',
        loadComponent: () => import('./pages/forbidden/forbidden').then((c) => c.Forbidden),
      },
      {
        path: 'organization',
        loadChildren: () =>
          import('@modules/organization/organization.routes').then((m) => m.organizationRoutes),
      },
      {
        path: 'configuration',
        loadChildren: () =>
          import('@modules/configuration/configuration.routes').then((m) => m.configurationRoutes),
      },
      {
        path: 'education',
        loadChildren: () =>
          import('@modules/education/education.routes').then((m) => m.educationRoutes),
      },
      {
        path: 'students',
        loadChildren: () =>
          import('@modules/students/students.routes').then((m) => m.studentsRoutes),
      },
      {
        path: 'my-children',
        loadChildren: () =>
          import('@modules/students/students.routes').then((m) => m.myChildrenRoutes),
      },
      {
        path: 'diagnosis',
        loadChildren: () =>
          import('@modules/diagnosis/diagnosis.routes').then((m) => m.diagnosisRoutes),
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
        loadChildren: () => import('@modules/catalog/catalog.routes').then((m) => m.catalogRoutes),
      },
      {
        path: '**',
        loadComponent: () => import('./pages/not-found/not-found').then((c) => c.NotFound),
      },
    ],
  },
];
