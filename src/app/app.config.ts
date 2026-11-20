import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import {
  NAV_ITEMS,
  provideAuth,
  provideBranding,
  provideEffectiveSettings,
  provideHttp,
  provideI18n,
  provideTheme,
} from '@core';
import { CONFIGURATION_NAV_ITEMS } from '@modules/configuration/configuration.navigation';
import { IDENTITY_NAV_ITEMS } from '@modules/identity/identity.navigation';
import { ORGANIZATION_NAV_ITEMS } from '@modules/organization/organization.navigation';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttp(),
    provideI18n(),
    provideTheme(),
    provideAuth(),
    provideBranding(),
    provideEffectiveSettings(),
    { provide: NAV_ITEMS, multi: true, useValue: ORGANIZATION_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: IDENTITY_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: CONFIGURATION_NAV_ITEMS },
  ],
};
