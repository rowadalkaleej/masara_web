import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { APP_CONFIG } from '../config/app-config';
import { AuthService } from './auth.service';
import {
  SpecialEducationScope,
  SpecialEducationScopeService,
} from './special-education-scope.service';

const URL = '/api/v1/identity/me/special-education-scope';
const branch = { id: 'b1', code: 'B1', nameAr: 'فرع', nameEn: 'Branch', isActive: true };
const scope = (head: boolean, branches = [branch]): SpecialEducationScope => ({
  isHeadSupervisor: head,
  supervisorBranches: branches,
});

describe('SpecialEducationScopeService', () => {
  const user = signal<{ id: string; mustChangePassword: boolean } | null>(null);
  let service: SpecialEducationScopeService;
  let http: HttpTestingController;

  beforeEach(() => {
    user.set({ id: 'u1', mustChangePassword: false });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: AuthService, useValue: { user } },
      ],
    });
    service = TestBed.inject(SpecialEducationScopeService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it.each([
    ['a Head Supervisor without branches', scope(true, []), true],
    ['a Supervisor of one branch', scope(false), true],
    ['anyone else', scope(false, []), false],
  ])('decides whether the user is a Supervisor: %s', async (_who, answer, expected) => {
    const loaded = service.ensure();
    http.expectOne(URL).flush(answer);
    await loaded;
    expect(service.isSupervisor()).toBe(expected);
  });

  it('shares a running request and keeps the answer', async () => {
    const both = Promise.all([service.ensure(), service.refresh()]);
    http.expectOne(URL).flush(scope(false));
    await both;
    await service.ensure();
    http.expectNone(URL);
  });

  it('never gives one user the answer of another', async () => {
    const loaded = service.ensure();
    http.expectOne(URL).flush(scope(true));
    await loaded;
    user.set({ id: 'u2', mustChangePassword: false });
    expect(service.isSupervisor()).toBe(false);

    const next = service.ensure();
    http.expectOne(URL).flush(scope(false, []));
    await next;
    expect(service.isSupervisor()).toBe(false);
  });

  it('does not take a failure for a "no": it rejects and the next call asks again', async () => {
    const first = service.ensure();
    http.expectOne(URL).flush(null, { status: 503, statusText: 'Unavailable' });
    await expect(first).rejects.toMatchObject({ status: 503 });

    const second = service.ensure();
    http.expectOne(URL).flush(scope(true));
    await second;
    expect(service.isSupervisor()).toBe(true);
  });

  it('keeps the last answer when a refresh fails', async () => {
    const loaded = service.ensure();
    http.expectOne(URL).flush(scope(true));
    await loaded;
    const refreshed = service.refresh();
    http.expectOne(URL).flush(null, { status: 503, statusText: 'Unavailable' });
    await expect(refreshed).rejects.toMatchObject({ status: 503 });
    expect((await service.ensure()).isHeadSupervisor).toBe(true);
    expect(service.isSupervisor()).toBe(true);
  });

  it('asks nothing while signed out or on a temporary password', async () => {
    user.set(null);
    await service.ensure();
    user.set({ id: 'u1', mustChangePassword: true });
    await service.ensure();
    http.expectNone(URL);
  });
});
