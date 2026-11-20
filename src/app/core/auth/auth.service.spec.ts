import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { provideRouter } from '@angular/router';
import { APP_CONFIG } from '../config/app-config';
import { authInterceptor } from '../http/auth.interceptor';
import { errorInterceptor } from '../http/error.interceptor';
import { AuthService } from './auth.service';
import { BranchContextService } from '../branch/branch-context.service';
import { flushAccess } from './testing';

describe('AuthService.restore', () => {
  let controller: HttpTestingController;
  let auth: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'auth/sign-in', children: [] }]),
        provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    controller = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  it('resumes the session from the refresh cookie', async () => {
    const restored = auth.restore();
    const req = controller.expectOne('/api/v1/identity/auth/refresh');
    expect(req.request.withCredentials).toBe(true);
    req.flush({
      accessToken: 't',
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
      user: { id: 'u1', fullName: 'Sara Ahmed', email: 'sara@rais.sa' },
    });
    await flushAccess(
      controller,
      [branch('ruh', 'RUH'), branch('jed', 'JED')],
      ['identity.users.view'],
    );
    await restored;

    expect(auth.status()).toBe('authenticated');
    expect(auth.user()?.fullName).toBe('Sara Ahmed');
    expect(auth.accessToken()).toBe('t');
    expect(TestBed.inject(BranchContextService).activeBranchId()).toBe('ruh');
    expect(auth.hasPermission('identity.users.view')).toBe(true);
  });

  it('starts signed out when there is no valid cookie, without throwing', async () => {
    const restored = auth.restore();
    controller
      .expectOne('/api/v1/identity/auth/refresh')
      .flush({ code: 'auth.session_expired' }, { status: 401, statusText: 'Unauthorized' });
    await restored;

    expect(auth.status()).toBe('anonymous');
    expect(auth.isAuthenticated()).toBe(false);
  });
});

describe('AuthService branch context', () => {
  let controller: HttpTestingController;
  let auth: AuthService;
  let context: BranchContextService;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'auth/sign-in', children: [] }]),
        provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    controller = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    context = TestBed.inject(BranchContextService);
  });

  afterEach(() => controller.verify());

  async function signIn(stored: string | null, permissions: string[]): Promise<void> {
    if (stored) {
      localStorage.setItem('masara.branch.u1', stored);
    }
    const restored = auth.restore();
    controller.expectOne('/api/v1/identity/auth/refresh').flush({
      accessToken: 't',
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
      user: { id: 'u1', fullName: 'Sara', email: 'sara@rais.sa', mustChangePassword: false },
    });
    await flushAccess(controller, [branch('ruh', 'RUH'), branch('jed', 'JED')], permissions);
    await restored;
  }

  it('restores the last branch the user chose', async () => {
    await signIn('jed', []);
    expect(context.activeBranchId()).toBe('jed');
  });

  it('ignores a stored branch the user no longer has', async () => {
    await signIn('dmm', []);
    expect(context.activeBranchId()).toBe('ruh');
  });

  it('switching branch replaces the permissions and sends the new branch', async () => {
    await signIn(null, ['identity.users.view']);
    expect(auth.hasPermission('identity.users.view')).toBe(true);

    const switched = auth.switchBranch('jed');
    const req = controller.expectOne('/api/v1/identity/me/permissions');
    expect(req.request.headers.get('X-Branch-Id')).toBeNull(); // the context interceptor is not under test here
    req.flush({ branchId: 'jed', permissions: ['configuration.settings.view'] });
    expect(await switched).toBe(true);

    expect(context.activeBranchId()).toBe('jed');
    expect(auth.hasPermission('identity.users.view')).toBe(false);
    expect(localStorage.getItem('masara.branch.u1')).toBe('jed');
  });

  it('a refused branch reloads access once and moves to a branch the user still has', async () => {
    await signIn('jed', ['identity.users.view']);
    const http = TestBed.inject(HttpClient);
    const refused = { code: 'identity.scope.branch_not_accessible', title: 'x' };

    const first = firstValueFrom(http.get('/api/v1/identity/users')).catch(() => null);
    const second = firstValueFrom(http.get('/api/v1/identity/roles')).catch(() => null);
    controller.expectOne('/api/v1/identity/users').flush(refused, { status: 403, statusText: 'x' });
    controller.expectOne('/api/v1/identity/roles').flush(refused, { status: 403, statusText: 'x' });
    await Promise.all([first, second]);

    expect(context.activeBranchId()).toBeNull();
    await flushAccess(controller, [branch('ruh', 'RUH')], ['identity.roles.view']);

    expect(context.activeBranchId()).toBe('ruh');
    expect(auth.hasPermission('identity.roles.view')).toBe(true);
  });

  it('the timed refresh picks up a newly assigned branch and keeps the chosen one', async () => {
    await signIn('jed', []);
    const refreshed = (
      auth as unknown as { refreshPermissions(): Promise<void> }
    ).refreshPermissions();
    await flushAccess(
      controller,
      [branch('ruh', 'RUH'), branch('jed', 'JED'), branch('mkk', 'MKK')],
      ['identity.users.view'],
    );
    await refreshed;

    expect(context.branches().map((b) => b.code)).toEqual(['RUH', 'JED', 'MKK']);
    expect(context.activeBranchId()).toBe('jed');
    expect(auth.hasPermission('identity.users.view')).toBe(true);
  });

  it('loads no access for a user who must change a temporary password', async () => {
    const restored = auth.restore();
    controller.expectOne('/api/v1/identity/auth/refresh').flush({
      accessToken: 't',
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
      user: { id: 'u1', fullName: 'Sara', email: 'sara@rais.sa', mustChangePassword: true },
    });
    await restored;
    controller.expectNone('/api/v1/identity/me/branches');
    expect(auth.permissions().size).toBe(0);
  });
});

function branch(id: string, code: string) {
  return { id, code, nameAr: code, nameEn: code, isActive: true, roles: [] };
}
