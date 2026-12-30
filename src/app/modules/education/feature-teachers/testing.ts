import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  APP_CONFIG,
  AuthService,
  BranchContextService,
  DEFINITION_TYPES,
  LanguageService,
  MyBranch,
  provideHttp,
  provideTheme,
} from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { educationRoutes } from '../education.routes';
import { EDUCATION_DEFINITION_TYPES } from '../education.types';

@Component({ template: 'forbidden' })
class Forbidden {}

export const VIEW = ['education.structure.view', 'education.teachers.view'];
export const MANAGE = [...VIEW, 'education.teachers.manage'];

export const SPECIALISTS = '/api/v1/education/branches/ruh/specialists';

const branch = (id: string, nameAr: string, nameEn: string): MyBranch => ({
  id,
  code: id.toUpperCase(),
  nameAr,
  nameEn,
  isActive: true,
  roles: [],
});
export const pageOf = (...items: unknown[]) => ({
  items,
  page: 1,
  pageSize: 20,
  totalCount: items.length,
});

/** Opens a page of the module for someone with these permissions in Riyadh: the real services over a mocked API, with keys as texts. */
export async function openEducation(
  url: string,
  permissions: string[],
  language: 'ar' | 'en' = 'ar',
  inBranch = true,
) {
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { [language]: {} },
        translocoConfig: { availableLangs: ['ar', 'en'], defaultLang: language },
      }),
    ],
    providers: [
      provideRouter(
        [
          { path: 'education', children: educationRoutes },
          { path: 'forbidden', component: Forbidden },
        ],
        withComponentInputBinding(),
      ),
      provideHttp(),
      provideHttpClientTesting(),
      provideTheme(),
      { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      {
        provide: DEFINITION_TYPES,
        multi: true,
        useValue: [
          ...EDUCATION_DEFINITION_TYPES,
          {
            type: 'catalog.specialization',
            api: '/catalog/specializations',
            route: '/catalog/specializations',
            labelKey: 'definitions.types.catalog_specialization',
          },
          {
            type: 'catalog.domain',
            api: '/catalog/domains',
            route: '/catalog/domains',
            labelKey: 'definitions.types.catalog_domain',
          },
        ],
      },
    ],
  });
  await TestBed.inject(LanguageService).use(language);
  const http = TestBed.inject(HttpTestingController);
  const context = TestBed.inject(BranchContextService);
  localStorage.clear();
  const restored = TestBed.inject(AuthService).restore();
  http.expectOne('/api/v1/identity/auth/refresh').flush({
    ...{ accessToken: 't', expiresAt: new Date(Date.now() + 900_000).toISOString() },
    user: { id: 'me', fullName: 'Sara', mustChangePassword: false },
  });
  for (const [address, body] of [
    [
      'branches',
      inBranch ? [branch('ruh', 'الرياض', 'Riyadh'), branch('jed', 'جدة', 'Jeddah')] : [],
    ],
    ['permissions', { branchId: inBranch ? 'ruh' : null, permissions }],
  ] as const) {
    await new Promise((resolve) => setTimeout(resolve));
    http.expectOne((r) => r.url === `/api/v1/identity/me/${address}`).flush(body);
  }
  await restored;
  const harness = await RouterTestingHarness.create();
  await TestBed.inject(Router).navigateByUrl(url);
  harness.detectChanges();
  const el = harness.fixture.nativeElement as HTMLElement;
  const tick = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    harness.detectChanges();
  };
  /** The one request to this address, once it goes out: the page waits for the typing to stop. */
  const requestTo = async (address: string, method = 'GET') => {
    const matches = () => http.match((r) => r.url === address && r.method === method);
    for (let i = 0; i < 300; i++) {
      harness.detectChanges();
      const found = matches();
      if (found.length > 1) throw new Error(`${found.length} requests to ${address}`);
      if (found.length) return found[0];
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error(`No ${method} ${address}`);
  };
  return {
    el,
    http,
    context,
    tick,
    requestTo,
    rows: () => [...el.querySelectorAll<HTMLElement>('tr.mat-mdc-row')],
    answer: async (body: unknown, address = SPECIALISTS) => {
      const request = await requestTo(address);
      request.flush(body as object);
      await tick();
      return request.request;
    },
  };
}
