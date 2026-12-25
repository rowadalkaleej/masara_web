import { Routes } from '@angular/router';
import { moduleTexts } from '@core';

/** The signed-in user's own pages, at `/me`. Every signed-in user may open them. */
export const identityMeRoutes: Routes = [
  {
    path: '',
    ...moduleTexts('identity'),
    children: [
      { path: '', loadComponent: () => import('./feature-me/my-profile').then((c) => c.MyProfile) },
      {
        path: 'sessions',
        loadComponent: () => import('./feature-me/my-sessions').then((c) => c.MySessions),
      },
      {
        path: 'password',
        loadComponent: () => import('./feature-me/change-password').then((c) => c.ChangePassword),
      },
    ],
  },
];
