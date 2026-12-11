import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import {
  DEFINITION_TYPES,
  MY_CHILD_CARDS,
  NAV_ITEMS,
  STUDENT_FILE_TABS,
  provideAuth,
  provideEffectiveSettings,
  provideHttp,
  provideI18n,
  provideTheme,
} from '@core';
import { CATALOG_DEFINITION_TYPES } from '@modules/catalog';
import { CATALOG_NAV_ITEMS } from '@modules/catalog/catalog.navigation';
import {
  DIAGNOSIS_CHILD_CARDS,
  DIAGNOSIS_NAV_ITEMS,
  DIAGNOSIS_STUDENT_TABS,
} from '@modules/diagnosis';
import { CONFIGURATION_NAV_ITEMS } from '@modules/configuration/configuration.navigation';
import { EDUCATION_DEFINITION_TYPES } from '@modules/education';
import { EDUCATION_NAV_ITEMS } from '@modules/education/education.navigation';
import { IDENTITY_NAV_ITEMS } from '@modules/identity/identity.navigation';
import { NOTIFICATIONS_NAV_ITEMS } from '@modules/notifications/notifications.navigation';
import { ORGANIZATION_NAV_ITEMS } from '@modules/organization/organization.navigation';
import { STUDENTS_NAV_ITEMS } from '@modules/students/students.navigation';
import { HOME_NAV_ITEMS, provideHomeBadges } from '@modules/home';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttp(),
    provideI18n(),
    provideTheme(),
    provideAuth(),
    provideEffectiveSettings(),
    provideHomeBadges(),
    { provide: NAV_ITEMS, multi: true, useValue: HOME_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: ORGANIZATION_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: IDENTITY_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: CONFIGURATION_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: EDUCATION_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: CATALOG_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: STUDENTS_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: DIAGNOSIS_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: NOTIFICATIONS_NAV_ITEMS },
    { provide: STUDENT_FILE_TABS, multi: true, useValue: DIAGNOSIS_STUDENT_TABS },
    { provide: MY_CHILD_CARDS, multi: true, useValue: DIAGNOSIS_CHILD_CARDS },
    { provide: DEFINITION_TYPES, multi: true, useValue: EDUCATION_DEFINITION_TYPES },
    { provide: DEFINITION_TYPES, multi: true, useValue: CATALOG_DEFINITION_TYPES },
  ],
};
