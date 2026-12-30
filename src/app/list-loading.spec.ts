import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  BranchContextService,
  DEFINITION_TYPES,
  provideHttp,
  provideTheme,
} from '@core';
import { CATALOG_DEFINITION_TYPES } from '@modules/catalog';
import { EDUCATION_DEFINITION_TYPES } from '@modules/education';
import { catalogRoutes } from '@modules/catalog/catalog.routes';
import { configurationRoutes } from '@modules/configuration/configuration.routes';
import { educationRoutes } from '@modules/education/education.routes';
import { identityMeRoutes } from '@modules/identity/identity-me.routes';
import { identityRoutes } from '@modules/identity/identity.routes';
import { notificationsRoutes } from '@modules/notifications/notifications.routes';
import { organizationRoutes } from '@modules/organization/organization.routes';
import { studentsRoutes } from '@modules/students/students.routes';

const page = { items: [], page: 1, pageSize: 20, totalCount: 0 };

describe('a list, while it is read for the first time', () => {
  afterEach(() => vi.useRealTimers());

  async function open(url: string) {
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
            { path: 'configuration', children: configurationRoutes },
            { path: 'education', children: educationRoutes },
            { path: 'identity', children: identityRoutes },
            { path: 'me', children: identityMeRoutes },
            { path: 'notifications', children: notificationsRoutes },
            { path: 'organization', children: organizationRoutes },
            { path: 'students', children: studentsRoutes },
          ],
          withComponentInputBinding(),
        ),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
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
            isGuardian: () => false,
            hasBothPortals: () => false,
            portal: () => 'staff',
            user: () => ({ id: 'u1', mustChangePassword: false }),
            permissions: () => new Set<string>(),
            hasPermission: () => true,
            hasPermissionAny: () => true,
          },
        },
      ],
    });
    TestBed.inject(BranchContextService).replace({
      userId: 'u1',
      branches: [
        { id: 'b1', code: 'RUH', nameAr: 'الرياض', nameEn: 'Riyadh', isActive: true, roles: [] },
      ],
      activeBranchId: 'b1',
    });
    const harness = await RouterTestingHarness.create();
    // The page waits a moment before it asks: that moment counts too.
    vi.useFakeTimers({
      toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'],
    });
    const opened = TestBed.inject(Router).navigateByUrl(url);
    await vi.advanceTimersByTimeAsync(0);
    await opened;
    harness.detectChanges();
    const el = harness.fixture.nativeElement as HTMLElement;
    const http = TestBed.inject(HttpTestingController);
    return {
      el,
      wait: async () => {
        await vi.advanceTimersByTimeAsync(300);
        harness.detectChanges();
      },
      /** Every request gets an empty answer: a page of a list, or a list. */
      answer: async () => {
        for (let i = 0; i < 4; i++) {
          http.match(() => true).forEach((r) => r.flush(isPage(r.request.url) ? page : []));
          await vi.advanceTimersByTimeAsync(300);
          harness.detectChanges();
        }
      },
    };
  }
  /** These answer with the whole list. */
  const isPage = (url: string) => !/lookup|types|years|cities|sessions$|options|lists\//.test(url);

  it.each([
    ['/identity/users', 'table.empty'],
    ['/identity/roles', 'table.empty'],
    ['/identity/security-activity', 'identity.events.empty'],
    ['/me/sessions', 'identity.sessions.none'],
    ['/organization/branches', 'table.empty'],
    ['/configuration/history', 'configuration.history.empty'],
    ['/students', 'students.list.empty'],
    ['/students/parents', 'students.parents.empty'],
    ['/education/groups', 'definitions.list.empty'],
    ['/education/teachers', 'education.teachers.empty'],
    ['/education/subjects', 'definitions.list.empty'],
    ['/notifications/deliveries', 'notifications.deliveries.empty'],
  ])('says that it loads, and only then that it is empty: %s', async (url, empty) => {
    const { el, wait, answer } = await open(url);
    const loads = () => {
      expect(el.textContent).not.toContain(empty);
      expect(el.querySelector('app-skeleton')).not.toBeNull();
    };
    loads();
    await wait();
    loads();
    await answer();
    expect(el.textContent).toContain(empty);
    expect(el.querySelector('app-skeleton')).toBeNull();
  });
});
