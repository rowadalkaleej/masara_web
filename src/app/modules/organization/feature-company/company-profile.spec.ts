import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, CompanyBrandingService, provideHttp, provideTheme } from '@core';
import { CompanyProfile } from './company-profile';

const company = {
  id: 'c1',
  code: 'RAIS',
  nameAr: 'رواد',
  nameEn: 'Rowad',
  email: null,
  phoneNumber: null,
  address: null,
  logoVersion: null,
  isActive: true,
  createdAt: '2026-11-20T00:00:00Z',
  version: 7,
};

describe('CompanyProfile', () => {
  function setUp(permissions: string[]) {
    TestBed.configureTestingModule({
      imports: [
        CompanyProfile,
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
            hasPermission: (p: string) => permissions.includes(p),
            accessToken: () => null,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(CompanyProfile);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/organization/company').flush(company);
    fixture.detectChanges();
    return { fixture, http, el: fixture.nativeElement as HTMLElement };
  }

  function type(el: HTMLElement, id: string, value: string): void {
    const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  it('saves with the loaded version and updates the branding', () => {
    const { fixture, http, el } = setUp([
      'organization.company.view',
      'organization.company.update',
    ]);
    type(el, 'nameEn', 'Rowad Schools');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));

    const req = http.expectOne('/api/v1/organization/company');
    expect(req.request.method).toBe('PUT');
    expect(req.request.headers.get('If-Match')).toBe('"7"');
    expect(req.request.body.nameEn).toBe('Rowad Schools');
    req.flush({ ...company, nameAr: 'مدارس رواد', nameEn: 'Rowad Schools', version: 8 });
    fixture.detectChanges();

    expect(['مدارس رواد', 'Rowad Schools']).toContain(
      TestBed.inject(CompanyBrandingService).name(),
    );
  });

  it('reloads the profile when someone else saved first', () => {
    const { http, el } = setUp(['organization.company.view', 'organization.company.update']);
    type(el, 'nameEn', 'Mine');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    http
      .expectOne((r) => r.method === 'PUT')
      .flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });

    const reload = http.expectOne(
      (r) => r.method === 'GET' && r.url === '/api/v1/organization/company',
    );
    reload.flush({ ...company, nameEn: 'Theirs', version: 9 });
    expect(el.querySelector<HTMLInputElement>('#nameEn')!.value).toBe('Theirs');
  });

  it('is read-only without the update permission', () => {
    const { el } = setUp(['organization.company.view']);
    expect(el.querySelector<HTMLInputElement>('#nameEn')!.disabled).toBe(true);
    expect(el.querySelector('button[type=submit]')).toBeNull();
    expect(el.textContent).not.toContain('organization.logo.upload');
  });
});
