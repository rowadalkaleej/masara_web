import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';

/** Lazy entry point of the Configuration module. Loaded by app.routes.ts only. */
export const configurationRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('configuration')],
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./feature-home/configuration-home').then((c) => c.ConfigurationHome),
      },
    ],
  },
];
