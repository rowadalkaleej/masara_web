import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, BranchContextService, provideHttp, provideTheme } from '@core';
import { IP } from './data-access/permissions';
import { iepRoutes } from './iep.routes';

@Component({ selector: 'app-stub', template: '' })
class Stub {}

describe('the address of the IEP module alone', () => {
  /** Where /iep leads someone with this role and these permissions. */
  async function leadsTo(roleKey: string, permissions: string[]) {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([
          { path: 'iep', children: iepRoutes },
          { path: 'home', component: Stub },
          { path: 'forbidden', component: Stub },
        ]),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: {
            accessToken: () => null,
            isAuthenticated: () => true,
            permissions: () => new Set(permissions),
            hasPermission: (p: string | readonly string[]) =>
              [p].flat().every((code) => permissions.includes(code)),
            hasPermissionAny: (p: readonly string[]) => p.some((c) => permissions.includes(c)),
          },
        },
      ],
    });
    TestBed.inject(BranchContextService).replace({
      userId: 'u1',
      branches: [
        {
          ...{ id: 'ruh', code: 'RUH', nameAr: 'الرياض', nameEn: 'Riyadh', isActive: true },
          roles: [{ id: 'r1', nameAr: 'دور', nameEn: 'Role', systemKey: roleKey }],
        },
      ],
      activeBranchId: 'ruh',
    });
    await RouterTestingHarness.create('/iep');
    return TestBed.inject(Router).url;
  }

  it('leads the care team to their day, also who may manage the Class Schedule', async () => {
    expect(await leadsTo('specialist', [IP.classSchedulesManage])).toBe('/iep/today');
  });

  it('leads who manages the Class Schedule there, and not to a refusal', async () => {
    expect(await leadsTo('branch_manager', [IP.classSchedulesManage])).toBe('/iep/class-schedule');
  });

  it('leads everybody else home', async () => {
    expect(await leadsTo('receptionist', [])).toBe('/home');
  });
});
