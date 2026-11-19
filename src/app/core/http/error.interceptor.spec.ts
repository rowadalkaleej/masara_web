import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { NotificationService } from '../notifications/notification.service';
import { ApiError } from './api-error';
import { errorInterceptor } from './error.interceptor';
import { skipAuthRetry } from './http-context';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let notifications: NotificationService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
    notifications = TestBed.inject(NotificationService);
  });

  async function fail(status: number, body: object): Promise<ApiError> {
    const request = firstValueFrom(http.get('/api/v1/identity/users'));
    controller.expectOne('/api/v1/identity/users').flush(body, { status, statusText: 'x' });
    return request.then(
      () => {
        throw new Error('expected failure');
      },
      (e: ApiError) => e,
    );
  }

  it('maps the body to ApiError and toasts a 403', async () => {
    const error = await fail(403, {
      code: 'identity.scope.branch_not_accessible',
      title: 'Forbidden',
    });

    expect(error.code).toBe('identity.scope.branch_not_accessible');
    expect(notifications.notifications().map((n) => n.messageKey)).toEqual(['errors.forbidden']);
  });

  it('toasts a stale-version conflict but leaves other 409s to the caller', async () => {
    await fail(409, { code: 'common.concurrency_conflict' });
    await fail(409, { code: 'organization.branch.code_taken' });

    expect(notifications.notifications().map((n) => n.messageKey)).toEqual([
      'errors.concurrencyConflict',
    ]);
  });

  it('leaves validation errors to the form', async () => {
    const error = await fail(400, {
      code: 'validation.failed',
      errors: [{ field: 'nameAr', code: 'validation.required' }],
    });

    expect(error.errors?.[0].field).toBe('nameAr');
    expect(notifications.notifications()).toEqual([]);
  });

  it('toasts server failures', async () => {
    await fail(503, {});

    expect(notifications.notifications()[0].messageKey).toBe('errors.unavailable');
  });

  it('raises no toast for a silent background request', async () => {
    const request = firstValueFrom(
      http.post('/api/v1/identity/auth/refresh', null, {
        context: skipAuthRetry({ silent: true }),
      }),
    );
    controller.expectOne('/api/v1/identity/auth/refresh').flush({}, { status: 0, statusText: 'x' });
    await request.catch(() => undefined);

    expect(notifications.notifications()).toEqual([]);
  });
});
