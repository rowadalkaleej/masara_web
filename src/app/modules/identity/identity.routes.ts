import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';

/** Lazy entry point of the Identity module. Loaded by app.routes.ts only. */
export const identityRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('identity')],
    children: [
      {
        path: '',
        loadComponent: () => import('./feature-home/identity-home').then((c) => c.IdentityHome),
      },
    ],
  },
];
