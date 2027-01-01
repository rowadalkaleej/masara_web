import { HttpRequest } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, Routes, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Translation, TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  DEFINITION_TYPES,
  DefinitionTypeInfo,
  LanguageCode,
  LanguageService,
  provideHttp,
  provideTheme,
} from '@core';
import { DefinitionDetails, DefinitionListItem, DefinitionSummary } from '@shared';
import { CATALOG_DEFINITION_TYPES } from '../catalog.types';

@Component({ template: 'forbidden' })
class Forbidden {}

/** What entries of the Catalog name. The app registers them with the Education module's types. */
const OF_EDUCATION: DefinitionTypeInfo[] = ['subject', 'grade'].map((kind) => ({
  type: `education.${kind}`,
  api: `/education/${kind}s`,
  route: `/education/${kind}s`,
  labelKey: `definitions.types.education_${kind}`,
}));

export const READER = ['catalog.view'];
export const MAINTAINER = ['catalog.view', 'catalog.special_education.manage'];

/**
 * Opens a Catalog screen for a user with these permissions, over a mocked API and with keys as texts. Given
 * translations, it shows them in their language instead.
 */
export async function openCatalog(
  url: string,
  routes: Routes,
  permissions: string[],
  translated?: { language: LanguageCode; translations: Translation },
) {
  const granted = new Set(permissions);
  const lang = translated?.language ?? 'en';
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { [lang]: translated?.translations ?? {} },
        translocoConfig: { availableLangs: [lang], defaultLang: lang },
      }),
    ],
    providers: [
      provideRouter(
        [...routes, { path: 'forbidden', component: Forbidden }],
        withComponentInputBinding(),
      ),
      provideHttp(),
      provideHttpClientTesting(),
      provideTheme(),
      { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      {
        provide: DEFINITION_TYPES,
        multi: true,
        useValue: [...CATALOG_DEFINITION_TYPES, ...OF_EDUCATION],
      },
      {
        provide: AuthService,
        useValue: {
          accessToken: () => null,
          isAuthenticated: () => true,
          permissions: () => granted,
          // They work in no branch, so they hold these in the whole organization.
          permissionsBranchId: () => null,
          hasPermission: (p: string | string[]) => [p].flat().every((code) => granted.has(code)),
          hasPermissionAny: (p: string[]) => p.some((code) => granted.has(code)),
        },
      },
    ],
  });
  if (translated) await TestBed.inject(LanguageService).use(lang);
  const harness = await RouterTestingHarness.create();
  await TestBed.inject(Router).navigateByUrl(url);
  harness.detectChanges();
  const el = harness.fixture.nativeElement as HTMLElement;
  const http = TestBed.inject(HttpTestingController);
  return {
    harness,
    el,
    http,
    /**
     * The one request to this address, with these parameters if given, once it goes out: a busy machine takes longer
     * than the page's debounce.
     */
    requestTo: async (url: string, params: Record<string, string> = {}) => {
      const wanted = (r: HttpRequest<unknown>) =>
        r.url === url &&
        Object.entries(params).every(([key, value]) => r.params.get(key) === value);
      const wait = async (ms: number) => {
        await new Promise((resolve) => setTimeout(resolve, ms));
        harness.detectChanges();
      };
      let found = http.match(wanted);
      for (let i = 0; i < 300 && !found.length; i++) {
        await wait(10);
        found = http.match(wanted);
      }
      // A second request that should not be there may go out just after the first.
      await wait(50);
      found.push(...http.match(wanted));
      if (found.length !== 1) throw new Error(`${found.length} requests to ${url}`);
      return found[0];
    },
    type: (id: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>(`[id="${id}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      harness.detectChanges();
    },
    submit: () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      harness.detectChanges();
    },
    /** Accepts the open confirmation, and lets the request it stands before go out. */
    accept: async () => {
      harness.detectChanges();
      document.querySelector<HTMLElement>('mat-dialog-actions button[matButton="filled"]')!.click();
      for (let i = 0; i < 100 && document.querySelector('mat-dialog-container'); i++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    },
    /** Lets the page react to the answer of an action. */
    tick: async () => {
      await new Promise((resolve) => setTimeout(resolve));
      harness.detectChanges();
    },
  };
}

export const summary = (id: string, type: string): DefinitionSummary => ({
  id,
  type: `catalog.${type}`,
  code: id.toUpperCase(),
  nameAr: `${id} ar`,
  nameEn: `${id} en`,
  parentId: null,
  sequence: 1,
  isActive: true,
  isEffectivelyActive: true,
});

/** A seeded entry, not reviewed yet, as its list returns it. */
export const listItem = (
  id: string,
  type: string,
  extra: Partial<DefinitionListItem> = {},
): DefinitionListItem => ({
  ...summary(id, type),
  isReviewed: false,
  revision: 1,
  childCount: 0,
  attributes: {},
  createdAt: '2026-01-01T00:00:00Z',
  ...extra,
});

export const detailsOf = (
  id: string,
  type: string,
  extra: Partial<DefinitionDetails> = {},
): DefinitionDetails => ({
  ...summary(id, type),
  descriptionAr: null,
  descriptionEn: null,
  ancestors: [],
  attributes: {},
  references: {},
  links: {},
  reviewedAt: null,
  reviewedBy: null,
  reviewedByName: null,
  reviewedByNameEn: null,
  revision: 1,
  createdAt: '2026-01-01T00:00:00Z',
  createdBy: null,
  version: 7,
  ...extra,
});
