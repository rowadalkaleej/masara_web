import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { APP_CONFIG } from '../config/app-config';
import { authInterceptor } from '../http/auth.interceptor';
import { errorInterceptor } from '../http/error.interceptor';
import { AuthService } from './auth.service';
import { BranchContextService } from '../branch/branch-context.service';
import { NotificationService } from '../notifications/notification.service';
import { flushAccess } from './testing';

const LOGIN = '/api/v1/identity/auth/login';
const LOGOUT = '/api/v1/identity/auth/logout';
const REFRESH = '/api/v1/identity/auth/refresh';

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
        provideRouter([
          { path: 'auth/sign-in', children: [] },
          // On the way when the page is opened again.
          { path: 'unavailable', children: [] },
        ]),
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
    const req = controller.expectOne('/api/v1/identity/me/permissions?portal=staff');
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
    controller.expectNone((r) => r.url === '/api/v1/identity/me/branches');
    expect(auth.permissions().size).toBe(0);
  });

  describe('isGuardian', () => {
    const reload = async (answer: () => Promise<void>) => {
      const loaded = auth.loadAccess();
      await answer();
      await loaded;
    };
    const becomeGuardian = () =>
      reload(() => flushAccess(controller, [], ['students.my_children.view'], true));

    it('follows the API, and is false when it does not say', async () => {
      await signIn(null, ['students.my_children.view']);
      expect(auth.isGuardian()).toBe(false);
      await becomeGuardian();
      expect(auth.isGuardian()).toBe(true);
      expect(context.activeBranchId()).toBeNull();
      await reload(() => flushAccess(controller, [], ['students.my_children.view'], false));
      expect(auth.isGuardian()).toBe(false);
    });

    it('is cleared on sign-out', async () => {
      await signIn(null, []);
      await becomeGuardian();
      const signedOut = auth.signOut();
      controller.expectOne('/api/v1/identity/auth/logout').flush(null);
      await signedOut;
      expect(auth.isGuardian()).toBe(false);
      expect(auth.permissions().size).toBe(0);
    });

    it('is cleared when the session ends', async () => {
      await signIn(null, []);
      await becomeGuardian();
      auth.endSession();
      expect(auth.isGuardian()).toBe(false);
    });

    it('is cleared with the permissions when access cannot be loaded', async () => {
      await signIn(null, []);
      await becomeGuardian();
      await reload(async () => {
        controller
          .expectOne('/api/v1/identity/me/branches?portal=staff')
          .flush(null, { status: 500, statusText: 'x' });
      });
      expect(auth.isGuardian()).toBe(false);
      expect(auth.permissions().size).toBe(0);
    });

    it('is cleared with the permissions when the password must be changed', async () => {
      await signIn(null, []);
      await becomeGuardian();
      auth.updateUser({ ...auth.user()!, mustChangePassword: true });
      await auth.loadAccess();
      expect(auth.isGuardian()).toBe(false);
      expect(auth.permissions().size).toBe(0);
    });
  });
});

/** The branches a page was made in, in order. */
let madeIn: (string | null)[] = [];

@Component({ template: '' })
class Page {
  constructor() {
    madeIn.push(inject(BranchContextService).activeBranchId());
  }
}

describe('AuthService.recoverBranch', () => {
  it.each(['/home', '/students?page=2'])('makes %s anew in the branch it picks', async (url) => {
    localStorage.clear();
    madeIn = [];
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', pathMatch: 'full', redirectTo: 'home' },
          { path: 'home', component: Page },
          { path: 'students', component: Page },
          { path: 'unavailable', children: [] },
        ]),
        provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    const controller = TestBed.inject(HttpTestingController);
    const auth = TestBed.inject(AuthService);
    const restored = auth.restore();
    controller.expectOne(REFRESH).flush(authResponse('t'));
    await flushAccess(controller, [branch('jed', 'JED'), branch('ruh', 'RUH')]);
    await restored;
    await RouterTestingHarness.create(url);
    expect(madeIn).toEqual(['jed']);

    const recovered = auth.recoverBranch();
    await flushAccess(controller, [branch('ruh', 'RUH')]);
    await recovered;

    expect(madeIn.at(-1)).toBe('ruh');
    expect(TestBed.inject(Router).url).toBe(url);
  });
});

describe('AuthService, a refresh that outlives its session', () => {
  let controller: HttpTestingController;
  let auth: AuthService;
  const warn = vi.fn();
  const refused = { status: 401, statusText: 'Unauthorized' };
  const expired = { code: 'auth.session_expired' };

  beforeEach(async () => {
    localStorage.clear();
    warn.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'auth/sign-in', children: [] }]),
        provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: NotificationService, useValue: { warn, error: vi.fn() } },
      ],
    });
    controller = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    await signIn('old');
  });

  afterEach(() => {
    vi.useRealTimers();
    controller.verify();
  });

  async function signIn(token: string): Promise<void> {
    const signedIn = firstValueFrom(auth.signIn('a@b.c', 'x'));
    controller.expectOne(LOGIN).flush(authResponse(token));
    await flushAccess(controller);
    await signedIn;
  }

  async function signOut(): Promise<void> {
    const signedOut = auth.signOut();
    controller.expectOne(LOGOUT).flush(null);
    await signedOut;
  }

  it.each([
    ['the person signed out', signOut],
    ['the server ended the session', async () => auth.endSession()],
  ])('changes nothing after %s, and plans no other', async (_, end) => {
    const answer = firstValueFrom(auth.refresh()).catch((e: unknown) => e);
    const late = controller.expectOne(REFRESH);
    await end();
    vi.useFakeTimers();
    late.flush(authResponse('late'));

    expect(auth.status()).toBe('anonymous');
    expect(auth.user()).toBeNull();
    expect(auth.accessToken()).toBeNull();
    expect(await answer).toBeInstanceOf(Error);
    vi.advanceTimersByTime(3_600_000);
    controller.expectNone(REFRESH);
  });

  it.each(['answered', 'refused'])(
    'leaves the next sign-in alone when the timer sent it and it is %s',
    async (how) => {
      await signOut();
      vi.useFakeTimers();
      const signedIn = firstValueFrom(auth.signIn('a@b.c', 'x'));
      controller.expectOne(LOGIN).flush(authResponse('old'));
      vi.advanceTimersByTime(841_000);
      const late = controller.expectOne(REFRESH);
      vi.useRealTimers();
      await flushAccess(controller);
      await signedIn;
      await signOut();
      await signIn('new');
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');

      if (how === 'answered') {
        late.flush(authResponse('late'));
      } else {
        late.flush(expired, refused);
      }
      // Nothing is asked for the menu and the guards either (`verify`).
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(auth.status()).toBe('authenticated');
      expect(auth.accessToken()).toBe('new');
      expect(warn).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
    },
  );

  it('is not shared with who asks after the next sign-in', async () => {
    firstValueFrom(auth.refresh()).catch(() => null);
    const late = controller.expectOne(REFRESH);
    await signOut();
    await signIn('new');

    const first = firstValueFrom(auth.refresh());
    const own = controller.expectOne(REFRESH);
    late.flush(authResponse('late'));
    // The end of the old one does not make room for another.
    const second = firstValueFrom(auth.refresh());
    own.flush(authResponse('newer'));
    expect(await Promise.all([first, second])).toEqual(['newer', 'newer']);
    expect(auth.accessToken()).toBe('newer');
  });

  it('does not say that the session ended when it is refused during a sign-out', async () => {
    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    const call = firstValueFrom(TestBed.inject(HttpClient).get('/api/v1/a')).catch(() => null);
    controller.expectOne('/api/v1/a').flush({}, refused);
    const refresh = controller.expectOne(REFRESH);
    const signedOut = auth.signOut();
    // The API has ended the session, and answers the refresh before the sign-out.
    refresh.flush(expired, refused);
    await call;
    controller.expectOne(LOGOUT).flush(null);
    await signedOut;

    expect(auth.status()).toBe('anonymous');
    expect(warn).not.toHaveBeenCalled();
    expect(navigateByUrl).toHaveBeenCalledExactlyOnceWith('/auth/sign-in');
  });

  it('does not sign the next person out when it was the one of the start-up', async () => {
    await signOut();
    const restored = auth.restore();
    const late = controller.expectOne(REFRESH);
    await auth.signOut();
    await signIn('new');
    late.flush(expired, refused);
    await restored;
    expect(auth.accessToken()).toBe('new');
  });
});

function authResponse(accessToken: string) {
  return {
    accessToken,
    expiresAt: new Date(Date.now() + 900_000).toISOString(),
    user: { id: 'u1', fullName: 'Sara', email: 'sara@rais.sa', mustChangePassword: false },
  };
}

function branch(id: string, code: string) {
  return { id, code, nameAr: code, nameEn: code, isActive: true, roles: [] };
}
