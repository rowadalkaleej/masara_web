import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  DEFINITION_TYPES,
  NotificationService,
  provideHttp,
  provideTheme,
} from '@core';
import { CATALOG_DEFINITION_TYPES } from '@modules/catalog';
import { catalogRoutes } from '@modules/catalog/catalog.routes';
import { EDUCATION_DEFINITION_TYPES } from '@modules/education';
import { educationRoutes } from '@modules/education/education.routes';
import { authResponse, flushAccess } from './core/auth/testing';

const PERMISSIONS = '/api/v1/identity/me/permissions';
const VIEWS = ['catalog.view', 'education.structure.view'];
const UNAVAILABLE = { status: 503, statusText: 'Service Unavailable' };
const riyadh = { id: 'ruh', code: 'RUH', nameAr: 'الرياض', nameEn: 'Riyadh', isActive: true };

/**
 * The API gives the change history of a module to who holds `audit.view` in the whole organization. A Branch Manager holds it in a branch, so
 * it is among their permissions there too.
 */
describe.each(['/catalog', '/education'])('the link to the change history on %s', (url) => {
  /** Signs in who works in Riyadh with these permissions there, and opens the page. */
  async function open(permissions = [...VIEWS, 'audit.view']) {
    localStorage.clear();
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
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const auth = TestBed.inject(AuthService);
    const restored = auth.restore();
    http.expectOne('/api/v1/identity/auth/refresh').flush(authResponse('t'));
    await flushAccess(http, [{ ...riyadh, roles: [] }], permissions);
    await restored;
    const harness = await RouterTestingHarness.create(url);
    const el = harness.fixture.nativeElement as HTMLElement;
    const settle = async () => {
      for (let i = 0; i < 3; i++) {
        await new Promise<void>((resolve) => setTimeout(resolve));
        harness.detectChanges();
      }
    };
    await settle();
    return {
      settle,
      link: () => el.querySelector(`a[href="${url}/history"]`),
      /** The one question about their permissions. */
      question: () => http.expectOne((r) => r.url === PERMISSIONS),
      asksNothing: () => http.expectNone((r) => r.url === PERMISSIONS),
      /** Their branches and permissions are read again, as after the timed refresh of the session. */
      readAccessAgain: async () => {
        const read = auth.loadAccess();
        await flushAccess(http, [{ ...riyadh, roles: [] }], permissions);
        await read;
        await settle();
      },
    };
  }

  it('is not offered to who holds the permission in a branch only', async () => {
    const { link, question, settle } = await open();
    // Not known yet: it would go again.
    expect(link()).toBeNull();
    const asked = question();
    expect(asked.request.headers.has('X-Branch-Id')).toBe(false);
    asked.flush({ branchId: null, permissions: VIEWS });
    await settle();
    expect(link()).toBeNull();
    expect(TestBed.inject(NotificationService).notifications()).toEqual([]);
  });

  it('is offered to who holds it in the whole organization, for as long as they do', async () => {
    const { link, question, readAccessAgain, settle } = await open();
    question().flush({ branchId: null, permissions: [...VIEWS, 'audit.view'] });
    await settle();
    expect(link()).not.toBeNull();

    // What was known stays until the next answer, so that the link does not come and go.
    await readAccessAgain();
    expect(link()).not.toBeNull();
    question().flush({ branchId: null, permissions: VIEWS });
    await settle();
    expect(link()).toBeNull();
  });

  it('is not offered to who does not hold it in their branch either, and nothing is asked', async () => {
    const { link, asksNothing } = await open(VIEWS);
    expect(link()).toBeNull();
    asksNothing();
  });

  it('is offered when nobody could say, because a failure is no refusal', async () => {
    const { link, question, readAccessAgain, settle } = await open();
    question().flush(null, UNAVAILABLE);
    await settle();
    expect(link()).not.toBeNull();
    expect(TestBed.inject(NotificationService).notifications()).toEqual([]);

    // A refusal that was read once stands while it cannot be read again.
    await readAccessAgain();
    question().flush({ branchId: null, permissions: VIEWS });
    await readAccessAgain();
    question().flush(null, UNAVAILABLE);
    await settle();
    expect(link()).toBeNull();
  });
});
