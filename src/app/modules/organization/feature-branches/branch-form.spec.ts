import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, provideHttp, provideTheme } from '@core';
import { BranchForm } from './branch-form';

describe('BranchForm', () => {
  function setUp() {
    TestBed.configureTestingModule({
      imports: [
        BranchForm,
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
          useValue: { accessToken: () => null, loadAccess: () => Promise.resolve() },
        },
      ],
    });
    const fixture = TestBed.createComponent(BranchForm);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const type = (id: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const submit = () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      fixture.detectChanges();
    };
    return { fixture, el, type, submit, http: TestBed.inject(HttpTestingController) };
  }

  it('upper-cases the code as typed and refuses one that breaks the rule before sending', () => {
    const { el, type, submit, http } = setUp();
    type('code', 'mkk-1');
    expect(el.querySelector<HTMLInputElement>('#code')!.value).toBe('MKK-1');

    type('code', 'a b');
    type('nameAr', 'فرع');
    type('nameEn', 'Branch');
    type('city', 'Makkah');
    submit();
    http.expectNone('/api/v1/organization/branches');
  });

  it('creates the branch and shows a taken code on the code field', () => {
    const { el, type, submit, http, fixture } = setUp();
    type('code', 'mkk');
    type('nameAr', 'فرع مكة');
    type('nameEn', 'Makkah');
    type('city', 'Makkah');
    submit();

    const req = http.expectOne('/api/v1/organization/branches');
    expect(req.request.body).toEqual(
      expect.objectContaining({ code: 'MKK', city: 'Makkah', email: null }),
    );
    req.flush(
      { code: 'organization.branches.code_taken' },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();

    expect(el.textContent).toContain('organization.branches.code_taken');
    expect(TestBed.inject(Router).url).toBe('/');
  });
});
