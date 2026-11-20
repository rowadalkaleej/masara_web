import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthResponse } from '../auth/auth.models';
import { AuthService } from '../auth/auth.service';
import { flushAccess } from '../auth/testing';
import { APP_CONFIG } from '../config/app-config';
import { authInterceptor } from './auth.interceptor';
import { errorInterceptor } from './error.interceptor';

const REFRESH = '/api/v1/identity/auth/refresh';
const LOGIN = '/api/v1/identity/auth/login';

function authResponse(token: string): AuthResponse {
  return {
    accessToken: token,
    expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    user: {
      id: 'u1',
      fullName: 'Platform Administrator',
      email: 'admin@masara.test',
      phoneNumber: null,
      preferredLanguage: null,
      hasProfileImage: false,
      mustChangePassword: false,
    },
  };
}

describe('authInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let auth: AuthService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'auth/sign-in', children: [] }]),
        provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);

    const signedIn = firstValueFrom(auth.signIn('admin@masara.test', 'x'));
    controller.expectOne(LOGIN).flush(authResponse('old'));
    await flushAccess(controller);
    await signedIn;
  });

  afterEach(() => controller.verify());

  it('sends the bearer token, and cookies only to auth/*', () => {
    void firstValueFrom(http.get('/api/v1/identity/me'));
    const req = controller.expectOne('/api/v1/identity/me');
    expect(req.request.headers.get('Authorization')).toBe('Bearer old');
    expect(req.request.withCredentials).toBe(false);
    req.flush({});
  });

  it('refreshes once for concurrent 401s and retries each call with the new token', async () => {
    const calls = ['/api/v1/a', '/api/v1/b', '/api/v1/c'].map((url) =>
      firstValueFrom(http.get(url)),
    );
    for (const url of ['/api/v1/a', '/api/v1/b', '/api/v1/c']) {
      controller
        .expectOne(url)
        .flush({ code: 'auth.session_expired' }, { status: 401, statusText: 'Unauthorized' });
    }

    const refresh = controller.expectOne(REFRESH);
    expect(refresh.request.withCredentials).toBe(true);
    refresh.flush(authResponse('new'));

    for (const url of ['/api/v1/a', '/api/v1/b', '/api/v1/c']) {
      const retry = controller.expectOne(url);
      expect(retry.request.headers.get('Authorization')).toBe('Bearer new');
      retry.flush({ ok: url });
    }
    expect(await Promise.all(calls)).toEqual([
      { ok: '/api/v1/a' },
      { ok: '/api/v1/b' },
      { ok: '/api/v1/c' },
    ]);
  });

  it('ends the session when the refresh fails', async () => {
    const call = firstValueFrom(http.get('/api/v1/a')).catch((e) => e);
    controller.expectOne('/api/v1/a').flush({}, { status: 401, statusText: 'Unauthorized' });
    controller
      .expectOne(REFRESH)
      .flush({ code: 'auth.session_expired' }, { status: 401, statusText: 'Unauthorized' });

    const error = await call;
    expect(error.status).toBe(401);
    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.status()).toBe('anonymous');
  });

  it('does not refresh on a 401 from sign-in itself', async () => {
    const attempt = firstValueFrom(auth.signIn('a@b.c', 'wrong')).catch((e) => e);
    controller
      .expectOne(LOGIN)
      .flush({ code: 'auth.invalid_credentials' }, { status: 401, statusText: 'Unauthorized' });

    expect((await attempt).code).toBe('auth.invalid_credentials');
    controller.expectNone(REFRESH);
  });
});
