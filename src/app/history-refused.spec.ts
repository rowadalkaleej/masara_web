import { Location } from '@angular/common';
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
  NotificationService,
  provideHttp,
  provideTheme,
} from '@core';
import { CATALOG_DEFINITION_TYPES } from '@modules/catalog';
import { catalogRoutes } from '@modules/catalog/catalog.routes';
import { EDUCATION_DEFINITION_TYPES } from '@modules/education';
import { educationRoutes } from '@modules/education/education.routes';
import { organizationRoutes } from '@modules/organization/organization.routes';
import { of } from 'rxjs';

@Component({ template: 'forbidden' })
class Forbidden {}

const named = { id: 'x1', code: 'X1', nameAr: 'Name', nameEn: 'Name', status: 'Active' };
const definition = {
  ...{ ...named, type: 'education.stage', ancestors: [], isActive: true, version: 1, revision: 1 },
  ...{
    isEffectivelyActive: true,
    attributes: {},
    links: {},
    references: {},
    createdAt: '2026-01-01',
  },
};

/**
 * The permissions of someone who holds `audit.view` in a branch, as a Branch Manager, have it too. The API still refuses them the whole audit
 * log, which is for who may read it in the whole organization, and the history of a record of another branch.
 */
describe('a history that the API refuses', () => {
  async function open(url: string, record: object, status: number) {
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
            { path: 'catalog', children: catalogRoutes },
            { path: 'education', children: educationRoutes },
            { path: 'organization', children: organizationRoutes },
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
          useValue: [...CATALOG_DEFINITION_TYPES, ...EDUCATION_DEFINITION_TYPES],
        },
        {
          provide: AuthService,
          useValue: {
            accessToken: () => null,
            isAuthenticated: () => true,
            portal: () => 'staff',
            user: () => ({ id: 'u1', mustChangePassword: false }),
            permissions: () => new Set(['audit.view']),
            permissionsBranchId: () => 'b1',
            permissionsIn: () => of(new Set<string>()),
            hasPermission: () => true,
            hasPermissionAny: () => true,
          },
        },
      ],
    });
    TestBed.inject(BranchContextService).replace({
      userId: 'u1',
      branches: [{ ...named, id: 'b1', isActive: true, roles: [] }],
      activeBranchId: 'b1',
    });
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    const el = harness.fixture.nativeElement as HTMLElement;
    let refused = 0;
    /** Answers what the page asks for, until this holds. After a while it gives up: what the test expects then says what is missing. */
    const until = async (holds: () => boolean) => {
      for (let i = 0; i < 500 && !holds(); i++) {
        await new Promise((resolve) => setTimeout(resolve, 5));
        harness.detectChanges();
        for (const r of http.match(() => true)) {
          if (r.cancelled) continue;
          const path = r.request.url;
          if (/\/audit$|\/history$/.test(path)) {
            refused++;
            r.flush({ code: 'x' }, { status, statusText: 'Refused' });
          } else if (path.endsWith('/x1')) r.flush(record);
          else r.flush([]);
        }
        harness.detectChanges();
      }
    };
    void TestBed.inject(Router).navigateByUrl(url);
    // The tab of a branch reads it once it is opened.
    const tab = () =>
      [...el.querySelectorAll<HTMLElement>('[role=tab]')].find((t) =>
        t.textContent!.includes('audit.history'),
      );
    await until(() => refused > 0 || !!tab());
    if (!refused) tab()?.click();
    await until(() => refused > 0);
    return { el, until, asked: () => refused };
  }

  it.each([
    ['/education/groups/x1', 404, { ...named, domainIds: [], warnings: [], capacity: 10 }],
    ['/education/academic-years/x1', 403, { ...named, terms: [] }],
    ['/education/stages/x1', 403, definition],
    ['/organization/branches/x1', 403, { ...named, city: 'Riyadh', isActive: true, version: 1 }],
  ])('leaves no trace on %s after a %i', async (url, status, record) => {
    const { el, until, asked } = await open(url, record, status);
    await until(() => !el.textContent.includes('audit.history'));
    expect(el.textContent).toContain('Name');
    expect(asked()).toBe(1);
    expect(el.textContent).not.toContain('audit.history');
    expect(el.querySelector('app-load-failed, app-audit-table')).toBeNull();
    expect(TestBed.inject(NotificationService).notifications()).toEqual([]);
  });

  it.each(['/education/history', '/catalog/history'])(
    'opens the page that says so in place of %s',
    async (url) => {
      const { el, until } = await open(url, {}, 403);
      await until(() => el.textContent === 'forbidden');
      expect(el.textContent).toBe('forbidden');
      // The address stays.
      expect(TestBed.inject(Location).path()).toBe(url);
      expect(TestBed.inject(NotificationService).notifications()).toEqual([]);
    },
  );

  it('stays where it is when it could not be read', async () => {
    const record = { ...named, terms: [] };
    const { el, until } = await open('/education/academic-years/x1', record, 503);
    await until(() => !!el.querySelector('app-load-failed'));
    expect(el.textContent).toContain('audit.history');
    expect(el.querySelector('app-audit-table app-load-failed')).not.toBeNull();
    // The table says it itself.
    expect(TestBed.inject(NotificationService).notifications()).toEqual([]);
  });
});
