import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { APP_CONFIG } from '../config/app-config';
import { authInterceptor } from '../http/auth.interceptor';
import { errorInterceptor } from '../http/error.interceptor';
import { AuthService } from './auth.service';
import { OrganizationWidePermissions } from './organization-wide-permissions';
import { authResponse, flushAccess } from './testing';

const PERMISSIONS = '/api/v1/identity/me/permissions';
const riyadh = { id: 'ruh', code: 'RUH', nameAr: 'الرياض', nameEn: 'Riyadh', isActive: true };

describe('OrganizationWidePermissions', () => {
  let http: HttpTestingController;
  let auth: AuthService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'auth/sign-in', children: [] }]),
        provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => http.verify());

  /** Signs in who holds `audit.view` in the active branch, or without a branch. */
  async function signIn(userId: string, branches = [{ ...riyadh, roles: [] }]): Promise<void> {
    const restored = auth.restore();
    http.expectOne('/api/v1/identity/auth/refresh').flush(authResponse('t', userId));
    await flushAccess(http, branches, ['audit.view']);
    await restored;
  }
  /** What the API answers about the whole organization. */
  const answer = (...permissions: string[]) => {
    TestBed.tick();
    http.expectOne((r) => r.url === PERMISSIONS).flush({ branchId: null, permissions });
    TestBed.tick();
  };

  it('never gives one user the answer of another, and asks nothing for nobody', async () => {
    await signIn('u1');
    const organization = TestBed.inject(OrganizationWidePermissions);
    answer('audit.view');
    expect(organization.has(['audit.view'])).toBe(true);

    const signedOut = auth.signOut();
    http.expectOne('/api/v1/identity/auth/logout').flush(null);
    await signedOut;
    TestBed.tick();
    expect(organization.has(['audit.view'])).toBe(false);
    http.expectNone((r) => r.url === PERMISSIONS);

    await signIn('u2');
    expect(organization.has(['audit.view'])).toBe(false);
    answer('catalog.view');
    expect(organization.has(['audit.view'])).toBe(false);
  });

  it('asks nothing for who works in no branch: what they hold is held in the whole organization', async () => {
    await signIn('u1', []);
    const organization = TestBed.inject(OrganizationWidePermissions);
    TestBed.tick();
    http.expectNone((r) => r.url === PERMISSIONS);
    expect(organization.has(['audit.view'])).toBe(true);
    expect(organization.has(['audit.view', 'catalog.view'])).toBe(false);
  });
});
