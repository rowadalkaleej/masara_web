import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, provideHttp, provideTheme } from '@core';
import { AssignmentItem, UserAccess } from '../data-access/models';
import { identityRoutes } from '../identity.routes';

@Component({ template: 'forbidden' })
class Forbidden {}

const assignment = (id: string, roleSystemKey: string): AssignmentItem => ({
  id,
  roleId: `role-${id}`,
  roleNameAr: id,
  roleNameEn: id,
  roleSystemKey,
  roleIsActive: true,
  scope: 'branch',
  scopeId: 'b1',
  assignedAt: '2026-01-01T00:00:00Z',
});

const access: UserAccess = {
  userId: 'u1',
  platform: [],
  branches: [
    {
      branchId: 'b1',
      code: 'B1',
      nameAr: 'فرع',
      nameEn: 'Branch',
      isActive: true,
      assignments: [
        assignment('teacher', 'teacher'),
        assignment('supervisor', 'branch_special_education_supervisor'),
      ],
    },
  ],
};

describe('UserAccessPage', () => {
  async function open(state?: { name: string }) {
    const granted = new Set(['identity.supervisors.appoint']);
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
            { path: 'identity', children: identityRoutes },
            { path: 'forbidden', component: Forbidden },
          ],
          withComponentInputBinding(),
        ),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: {
            accessToken: () => null,
            hasPermission: (p: string | string[]) => [p].flat().every((code) => granted.has(code)),
            hasPermissionAny: (p: string[]) => p.some((code) => granted.has(code)),
          },
        },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await TestBed.inject(Router).navigateByUrl('/identity/users/u1', { state });
    harness.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/identity/users/u1/access').flush(access);
    harness.detectChanges();
    return { http, el: harness.fixture.nativeElement as HTMLElement };
  }

  it('shows the name the list passed, and only the Supervisor role can be removed', async () => {
    const { http, el } = await open({ name: 'Person One' });

    expect(el.querySelector('h1')!.textContent).toBe('Person One');
    const items = [...el.querySelectorAll('.assignments li')];
    expect(items.map((li) => !!li.querySelector('button'))).toEqual([false, true]);
    expect(el.querySelector('.add')).toBeTruthy();
    // The API refuses the user's details to this caller.
    http.expectNone('/api/v1/identity/users/u1');
  });

  it('has a general title when opened without a name', async () => {
    const { el } = await open();
    expect(el.querySelector('h1')!.textContent).toBe('identity.access.title');
  });
});
