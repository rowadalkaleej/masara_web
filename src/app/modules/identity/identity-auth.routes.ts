import { Routes } from '@angular/router';
import { guestGuard, moduleTexts } from '@core';

/** Pages used before signing in, outside the app shell. Loaded by app.routes.ts at `/auth`. */
export const identityAuthRoutes: Routes = [
  {
    path: '',
    ...moduleTexts('identity'),
    loadComponent: () => import('./feature-auth/auth-layout/auth-layout').then((c) => c.AuthLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'sign-in' },
      {
        path: 'sign-in',
        canActivate: [guestGuard],
        title: 'identity.signIn.title',
        loadComponent: () => import('./feature-auth/sign-in/sign-in').then((c) => c.SignIn),
      },
      {
        path: 'forgot-password',
        canActivate: [guestGuard],
        title: 'identity.forgot.title',
        loadComponent: () => import('./feature-auth/forgot-password').then((c) => c.ForgotPassword),
      },
      {
        // Signed in or not: staff who are guardians come here too.
        path: 'guardian-portal-closed',
        title: 'identity.guardianPortalClosed.title',
        loadComponent: () =>
          import('./feature-auth/guardian-portal-closed').then((c) => c.GuardianPortalClosed),
      },
      {
        // The emailed link (invitation or reset); open whether or not someone is signed in here.
        path: 'reset-password',
        title: 'identity.reset.title',
        loadComponent: () => import('./feature-auth/reset-password').then((c) => c.ResetPassword),
      },
    ],
  },
];
