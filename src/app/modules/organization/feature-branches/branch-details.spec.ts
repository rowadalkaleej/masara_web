import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, provideHttp, provideTheme } from '@core';
import { BranchDetails as Branch } from '../data-access/models';
import { BranchDetails } from './branch-details';

const branch: Branch = {
  id: 'b1',
  code: 'RUH',
  nameAr: 'الرياض',
  nameEn: 'Riyadh',
  city: 'Riyadh',
  email: null,
  phoneNumber: null,
  address: null,
  logoVersion: null,
  isActive: true,
  deactivatedAt: null,
  manager: {
    userId: 'u1',
    fullName: 'Sara',
    fullNameEn: null,
    email: 'sara@example.test',
    isActive: true,
    hasManagerRole: false,
  },
  createdAt: '2026-01-01T00:00:00Z',
  version: 3,
};

describe('BranchDetails', () => {
  function setUp(permissions: string[]) {
    const granted = signal(new Set(permissions));
    TestBed.configureTestingModule({
      imports: [
        BranchDetails,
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
            permissions: granted.asReadonly(),
            hasPermission: (p: string) => granted().has(p),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(BranchDetails);
    fixture.componentRef.setInput('branchId', 'b1');
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    return { fixture, http, el: fixture.nativeElement as HTMLElement };
  }

  const tabs = (el: HTMLElement) =>
    [...el.querySelectorAll('[role="tab"]')].map((t) => t.textContent!.trim());

  it('says that the branch loads, then that it failed, and reads it again when asked', () => {
    const { fixture, http, el } = setUp([]);
    expect(el.querySelector('[role=status]')!.textContent).toContain('common.loading');

    const failure = { status: 500, statusText: 'Server Error' };
    http.expectOne('/api/v1/organization/branches/b1').flush(null, failure);
    fixture.detectChanges();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.querySelector('[role=alert]')!.textContent).toContain('common.loadFailed');

    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    http.expectOne('/api/v1/organization/branches/b1').flush(branch);
    fixture.detectChanges();
    expect(el.textContent).toContain('Riyadh');
  });

  it('shows only the tabs the user may open', () => {
    const { fixture, http, el } = setUp(['organization.branches.view']);
    http.expectOne('/api/v1/organization/branches/b1').flush(branch);
    fixture.detectChanges();

    expect(tabs(el)).toEqual(['organization.details.profile', 'organization.details.settings']);
    http.expectNone((r) => r.url.endsWith('/users'));
  });

  it('adds Users and History for holders of those permissions, loaded when opened', async () => {
    const { fixture, http, el } = setUp([
      'organization.branches.view',
      'identity.users.view',
      'audit.view',
    ]);
    http.expectOne('/api/v1/organization/branches/b1').flush(branch);
    fixture.detectChanges();

    expect(tabs(el)).toEqual([
      'organization.details.profile',
      'organization.details.users',
      'organization.details.settings',
      'audit.history',
    ]);
    // Tab contents load only when opened.
    http.expectNone((r) => r.url.endsWith('/users') || r.url.endsWith('/history'));
    el.querySelectorAll<HTMLElement>('[role="tab"]')[1].click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    http.expectOne((r) => r.url === '/api/v1/organization/branches/b1/users');
  });

  it('warns when the manager does not hold Branch Manager in the branch (D1)', () => {
    const { fixture, http, el } = setUp(['organization.branches.view', 'identity.users.view']);
    http.expectOne('/api/v1/organization/branches/b1').flush(branch);
    fixture.detectChanges();

    const warning = el.querySelector('.alert-warning')!;
    expect(warning.textContent).toContain('organization.manager.noRole');
    expect(warning.querySelector('a')!.getAttribute('href')).toBe('/identity/users/u1');
  });

  it('shows an empty state with a link back for a branch outside the scope', () => {
    const { fixture, http, el } = setUp(['organization.branches.view']);
    http
      .expectOne('/api/v1/organization/branches/b1')
      .flush({ code: 'organization.branches.not_found' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(el.textContent).toContain('organization.errors.organization.branches.not_found');
    expect(el.querySelector('a[href="/organization/branches"]')).not.toBeNull();
  });
});
