import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  BranchContextService,
  DEFINITION_TYPES,
  MyBranch,
  SpecialEducationScope,
  provideHttp,
  provideTheme,
} from '@core';
import { CATALOG_DEFINITION_TYPES } from '@modules/catalog';
import { ConfirmOptions, ConfirmService } from '@shared';
import { diagnosisRoutes } from '../diagnosis.routes';

@Component({ template: 'forbidden' })
class Forbidden {}

/** A branch where the user holds these system roles. */
export const branchWith = (id: string, ...systemKeys: string[]): MyBranch => ({
  id,
  code: id,
  nameAr: id,
  nameEn: id,
  isActive: true,
  roles: systemKeys.map((systemKey) => ({ id: systemKey, nameAr: '', nameEn: '', systemKey })),
});

/**
 * Opens a page of the module over a mocked API, with keys as texts, for someone with no permission: the API decides
 * who reads a student's diagnosis. `confirms` answers the confirmations; what was asked is in `asked`. `scope` answers
 * the supervision request of the routes that ask for it.
 */
export async function openDiagnosis(
  url: string,
  branches: MyBranch[] = [],
  scope?: SpecialEducationScope,
) {
  const confirms = { answer: true };
  const asked: ConfirmOptions[] = [];
  TestBed.configureTestingModule({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { en: {} },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      }),
    ],
    providers: [
      provideRouter(
        [
          { path: 'diagnosis', children: diagnosisRoutes },
          { path: 'forbidden', component: Forbidden },
        ],
        withComponentInputBinding(),
      ),
      provideHttp(),
      provideHttpClientTesting(),
      provideTheme(),
      { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      { provide: DEFINITION_TYPES, multi: true, useValue: CATALOG_DEFINITION_TYPES },
      {
        provide: AuthService,
        useValue: {
          accessToken: () => null,
          isAuthenticated: () => true,
          hasBothPortals: () => false,
          permissions: () => new Set(),
          user: () => ({ id: 'u1', mustChangePassword: false }),
          hasPermission: () => false,
          hasPermissionAny: () => false,
        },
      },
      {
        provide: ConfirmService,
        useValue: {
          ask: (options: ConfirmOptions) => (asked.push(options), Promise.resolve(confirms.answer)),
        },
      },
    ],
  });
  TestBed.inject(BranchContextService).replace({
    userId: 'u1',
    branches,
    activeBranchId: branches[0]?.id ?? null,
  });
  const http = TestBed.inject(HttpTestingController);
  const harness = await RouterTestingHarness.create();
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  const render = async () => {
    await settle();
    harness.detectChanges();
    await settle();
    harness.detectChanges();
  };
  const navigated = TestBed.inject(Router).navigateByUrl(url);
  if (scope) {
    await settle();
    http.expectOne('/api/v1/identity/me/special-education-scope').flush(scope);
  }
  await navigated;
  await render();
  const el = harness.fixture.nativeElement as HTMLElement;
  return {
    http,
    el,
    render,
    confirms,
    asked,
    /** The button with this text, on the page or in `root`. */
    button: (key: string, root: ParentNode = el) =>
      [...root.querySelectorAll('button')].find((b) => b.textContent!.includes(key)),
    /** The one request to this address, once it goes out: a search waits for the typing to stop. */
    requestTo: async (address: string) => {
      for (let i = 0; i < 300; i++) {
        harness.detectChanges();
        const found = http.match((r) => r.url === address);
        if (found.length > 1) throw new Error(`${found.length} requests to ${address}`);
        if (found.length) return found[0];
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      return http.expectOne((r) => r.url === address);
    },
  };
}
