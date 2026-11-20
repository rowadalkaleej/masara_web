import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { guestGuard } from '@core';

/** Pages used before signing in, outside the app shell. Loaded by app.routes.ts at `/auth`. */
export const identityAuthRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('identity')],
    loadComponent: () => import('./feature-auth/auth-layout/auth-layout').then((c) => c.AuthLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'sign-in' },
      {
        path: 'sign-in',
        canActivate: [guestGuard],
        title: 'Masara',
        loadComponent: () => import('./feature-auth/sign-in/sign-in').then((c) => c.SignIn),
      },
      {
        path: 'forgot-password',
        canActivate: [guestGuard],
        title: 'Masara',
        loadComponent: () => import('./feature-auth/forgot-password').then((c) => c.ForgotPassword),
      },
      {
        // The emailed link (invitation or reset); open whether or not someone is signed in here.
        path: 'reset-password',
        title: 'Masara',
        loadComponent: () => import('./feature-auth/reset-password').then((c) => c.ResetPassword),
      },
    ],
  },
];
