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
    ],
  },
];
