import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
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
import { myChildrenRoutes, studentsRoutes } from '@modules/students/students.routes';

const page = { items: [], page: 1, pageSize: 20, totalCount: 0 };

describe('a list that is read for the first time', () => {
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
            { path: 'my-children', children: myChildrenRoutes },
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
            permissionsBranchId: () => 'b1',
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
    /** A few times, as an answer can lead to another request. The failure of one cancels those beside it. */
    const settle = async (respond: (request: TestRequest) => void) => {
      for (let i = 0; i < 4; i++) {
        http.match(() => true).forEach((r) => !r.cancelled && respond(r));
        await vi.advanceTimersByTimeAsync(300);
        harness.detectChanges();
      }
    };
    return {
      el,
      wait: async () => {
        await vi.advanceTimersByTimeAsync(300);
        harness.detectChanges();
      },
      /** Every request gets an empty answer: a page of a list, a list, or what holds one. */
      answer: () => settle((r) => r.flush(emptyAnswer(r.request.url))),
      /** Every request fails as when the server cannot be reached for a moment. */
      fail: () => settle((r) => r.flush(null, { status: 503, statusText: 'Service Unavailable' })),
      /** As `answer`, but what `source` asks for gets `respond`. */
      answerWith: (source: RegExp, respond: (request: TestRequest) => void) =>
        settle((r) =>
          source.test(r.request.url) ? respond(r) : r.flush(emptyAnswer(r.request.url)),
        ),
      retry: () => {
        const buttons = [...el.querySelectorAll<HTMLButtonElement>('app-load-failed button')];
        expect(buttons).toHaveLength(1);
        buttons[0].click();
        harness.detectChanges();
      },
    };
  }
  const emptyAnswer = (url: string) => {
    if (url.endsWith('/notifications/me')) return { unreadCount: 0, page };
    if (url.endsWith('/me/teaching')) return { subjects: [], grades: [], assignments: [] };
    // These answer with the whole list.
    return /lookup|types|years|cities|sessions$|options|lists\/|terms$|my-children$/.test(url)
      ? []
      : page;
  };

  const LISTS = [
    ['/identity/users', 'table.empty'],
    ['/identity/roles', 'table.empty'],
    ['/identity/security-activity', 'identity.events.empty'],
    ['/me/sessions', 'identity.sessions.none'],
    ['/organization/branches', 'table.empty'],
    ['/configuration/history', 'configuration.history.empty'],
    ['/students', 'students.list.empty'],
    ['/students/parents', 'students.parents.empty'],
    ['/education/academic-years', 'education.years.empty'],
    ['/education/groups', 'definitions.list.empty'],
    ['/education/teachers', 'education.teachers.empty'],
    ['/education/assignments', 'education.assignments.noYear'],
    ['/education/my-teaching', 'education.myTeaching.empty'],
    ['/education/subjects', 'definitions.list.empty'],
    ['/notifications/deliveries', 'notifications.deliveries.empty'],
    ['/notifications', 'notifications.empty'],
    ['/my-children', 'students.myChildren.empty'],
  ];

  it.each(LISTS)('says that it loads, and only then that it is empty: %s', async (url, empty) => {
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

  it.each(LISTS)(
    'says that it could not be read, never that it is empty, and tries again: %s',
    async (url, empty) => {
      const { el, wait, answer, fail, retry } = await open(url);
      await wait();
      await fail();
      expect(el.textContent).toContain('common.loadFailed');
      expect(el.textContent).not.toContain(empty);
      expect(el.querySelector('app-skeleton')).toBeNull();
      retry();
      expect(el.querySelector('app-skeleton')).not.toBeNull();
      await answer();
      expect(el.textContent).toContain(empty);
      expect(el.querySelector('app-load-failed')).toBeNull();
    },
  );

  const named = { id: 'x1', code: 'X1', nameAr: 'Name', nameEn: 'Name', status: 'Active' };
  const pageOf = { ...page, items: [named], totalCount: 1 };
  it.each([
    ['/identity/users', 'identity.users.role', 'identity.users.allRoles', /\/roles$/, pageOf],
    [
      '/identity/users',
      'identity.users.branch',
      'identity.users.allBranches',
      /\/organization\/branches$/,
      pageOf,
    ],
    [
      '/identity/security-activity',
      'identity.users.branch',
      'identity.users.allBranches',
      /\/organization\/branches$/,
      pageOf,
    ],
    [
      '/identity/security-activity',
      'identity.events.type',
      'identity.events.allTypes',
      /\/types$/,
      ['Name'],
    ],
    [
      '/organization/branches',
      'organization.fields.city',
      'organization.branches.allCities',
      /\/cities$/,
      ['Name'],
    ],
    [
      '/education/groups',
      'education.fields.academicYear',
      'education.groups.allYears',
      /\/academic-years$/,
      [named],
    ],
    ['/students', 'students.fields.year', 'students.list.anyYear', /\/academic-years$/, [named]],
  ] as const)('a filter of %s says that its entries could not be loaded: %s', async (...filter) => {
    const [url, name, all, source, entries] = filter;
    const { el, answerWith } = await open(url);
    await answerWith(source, (r) => r.flush(null, { status: 503, statusText: 'Unavailable' }));
    const field = [...el.querySelectorAll('app-list-select')].find((f) =>
      f.querySelector(`[aria-label="${name}"]`),
    )!;
    expect(field.textContent).toContain(all);
    expect(field.querySelector('[role=status]')!.textContent).toBe('common.loadFailed');

    field.querySelector<HTMLElement>('button[aria-label="common.retry"]')!.click();
    await answerWith(source, (r) => r.flush(entries));
    expect(field.querySelector('[role=status]')!.textContent).toBe('');
    field.querySelector<HTMLElement>('mat-select')!.click();
    await answerWith(source, (r) => r.flush(entries));
    const options = [...document.querySelectorAll<HTMLElement>('mat-option')];
    expect(options.map((o) => o.textContent.trim())).toEqual([all, expect.stringMatching(/Name$/)]);
  });
});
