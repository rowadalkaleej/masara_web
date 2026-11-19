import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { APP_CONFIG } from '../config/app-config';
import { authInterceptor } from '../http/auth.interceptor';
import { errorInterceptor } from '../http/error.interceptor';
import { AuthService } from './auth.service';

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
    await restored;

    expect(auth.status()).toBe('authenticated');
    expect(auth.user()?.fullName).toBe('Sara Ahmed');
    expect(auth.accessToken()).toBe('t');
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
