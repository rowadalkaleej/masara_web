import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, provideHttp, provideTheme } from '@core';
import { SettingChange } from '../data-access/models';
import { SettingsHistory } from './settings-history';

const change: SettingChange = {
  id: 'c1',
  key: 'test.secret',
  category: 'documents',
  level: 'global',
  scopeId: 'co',
  branchCode: null,
  branchNameAr: null,
  branchNameEn: null,
  changeType: 'overrideSet',
  oldValue: null,
  newValue: null,
  masked: true,
  changedBy: 'u1',
  changedByName: 'Ahmed',
  changedByNameEn: null,
  changedByEmail: 'ahmed@example.test',
  changedAt: '2026-11-20T10:00:00Z',
};

describe('SettingsHistory', () => {
  function setUp(inputs: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      imports: [
        SettingsHistory,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: {
            accessToken: () => null,
            isAuthenticated: () => true,
            permissions: signal(new Set<string>()).asReadonly(),
            hasPermission: () => true,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(SettingsHistory);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return {
      fixture,
      http: TestBed.inject(HttpTestingController),
      el: fixture.nativeElement as HTMLElement,
    };
  }

  it('sends the filters from the URL', () => {
    const { http } = setUp({
      key: 'localization.defaultLanguage',
      level: 'branch',
      branchId: 'b1',
    });

    const req = http.expectOne((r) => r.url === '/api/v1/configuration/history');
    expect(req.request.params.get('key')).toBe('localization.defaultLanguage');
    expect(req.request.params.get('level')).toBe('branch');
    expect(req.request.params.get('branchId')).toBe('b1');
    expect(req.request.params.has('category')).toBe(false);
  });

  it('writes a changed filter back to the URL', () => {
    const { fixture, http } = setUp();
    http
      .expectOne((r) => r.url === '/api/v1/configuration/history')
      .flush({
        items: [],
        page: 1,
        pageSize: 20,
        totalCount: 0,
      });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    (
      fixture.componentInstance as unknown as { filter(c: Record<string, string | null>): void }
    ).filter({
      category: 'security',
    });

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { category: 'security' },
        queryParamsHandling: 'merge',
      }),
    );
  });

  it('never shows a masked value', () => {
    const { fixture, http, el } = setUp();
    http
      .expectOne((r) => r.url === '/api/v1/configuration/history')
      .flush({ items: [change], page: 1, pageSize: 20, totalCount: 1 });
    fixture.detectChanges();

    expect(el.textContent).toContain('configuration.history.masked');
    expect(el.textContent).not.toContain('→');
  });
});
