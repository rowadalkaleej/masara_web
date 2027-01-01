import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { TitleStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import {
  DEFINITION_TYPES,
  MY_CHILD_CARDS,
  NAV_ITEMS,
  PageTitleStrategy,
  STUDENT_ACTIONS,
  STUDENT_LINKS,
  STUDENT_MARKS,
  provideAuth,
  provideEffectiveSettings,
  provideHttp,
  provideI18n,
  provideTheme,
} from '@core';
import { CATALOG_DEFINITION_TYPES } from '@modules/catalog';
import { CATALOG_NAV_ITEMS } from '@modules/catalog/catalog.navigation';
import { CONFIGURATION_NAV_ITEMS } from '@modules/configuration/configuration.navigation';
import { CONVERSATIONS_STUDENT_LINKS, provideGuardianPresence } from '@modules/conversations';
import { CONVERSATIONS_NAV_ITEMS } from '@modules/conversations/conversations.navigation';
import {
  DIAGNOSIS_MY_CHILD_CARDS,
  DIAGNOSIS_STUDENT_ACTIONS,
  DIAGNOSIS_STUDENT_LINKS,
  DIAGNOSIS_STUDENT_MARKS,
} from '@modules/diagnosis';
import { DIAGNOSIS_NAV_ITEMS } from '@modules/diagnosis/diagnosis.navigation';
import { EDUCATION_DEFINITION_TYPES } from '@modules/education';
import { EDUCATION_NAV_ITEMS } from '@modules/education/education.navigation';
import { IEP_MY_CHILD_CARDS, IEP_STUDENT_LINKS } from '@modules/iep';
import { IEP_NAV_ITEMS } from '@modules/iep/iep.navigation';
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
    { provide: TitleStrategy, useExisting: PageTitleStrategy },
    provideHttp(),
    provideI18n(),
    provideTheme(),
    provideAuth(),
    provideEffectiveSettings(),
    provideHomeBadges(),
    provideGuardianPresence(),
    // In this order the entries stand in their group of the main menu.
    { provide: NAV_ITEMS, multi: true, useValue: HOME_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: STUDENTS_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: EDUCATION_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: DIAGNOSIS_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: IEP_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: CATALOG_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: CONVERSATIONS_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: ORGANIZATION_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: IDENTITY_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: NOTIFICATIONS_NAV_ITEMS },
    { provide: NAV_ITEMS, multi: true, useValue: CONFIGURATION_NAV_ITEMS },
    { provide: STUDENT_ACTIONS, multi: true, useValue: DIAGNOSIS_STUDENT_ACTIONS },
    { provide: STUDENT_LINKS, multi: true, useValue: DIAGNOSIS_STUDENT_LINKS },
    { provide: STUDENT_LINKS, multi: true, useValue: IEP_STUDENT_LINKS },
    { provide: STUDENT_LINKS, multi: true, useValue: CONVERSATIONS_STUDENT_LINKS },
    { provide: STUDENT_MARKS, multi: true, useValue: DIAGNOSIS_STUDENT_MARKS },
    { provide: MY_CHILD_CARDS, multi: true, useValue: DIAGNOSIS_MY_CHILD_CARDS },
    { provide: MY_CHILD_CARDS, multi: true, useValue: IEP_MY_CHILD_CARDS },
    { provide: DEFINITION_TYPES, multi: true, useValue: EDUCATION_DEFINITION_TYPES },
    { provide: DEFINITION_TYPES, multi: true, useValue: CATALOG_DEFINITION_TYPES },
  ],
};
