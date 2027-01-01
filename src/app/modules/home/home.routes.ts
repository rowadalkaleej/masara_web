import { Routes } from '@angular/router';
import { moduleTexts } from '@core';

/** Lazy entry point of the home page (role dashboards). Loaded by app.routes.ts only. Every signed-in user may open
 * it; what it shows depends on their permissions. */
export const homeRoutes: Routes = [
  {
    path: '',
    ...moduleTexts('home'),
    title: 'nav.home',
    loadComponent: () => import('./feature-home/home-page').then((c) => c.HomePage),
  },
];
