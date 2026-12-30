import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Component } from '@angular/core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, provideHttp, provideTheme } from '@core';
import { OrganizationHome } from './organization-home';

@Component({ template: '' })
class Blank {}

describe('OrganizationHome', () => {
  function setUp(mayView = true) {
    TestBed.configureTestingModule({
      imports: [
        OrganizationHome,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: 'organization/branches', component: Blank }]),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: { accessToken: () => null, hasPermission: () => mayView },
        },
      ],
    });
    const fixture = TestBed.createComponent(OrganizationHome);
    fixture.detectChanges();
    return { fixture, http: TestBed.inject(HttpTestingController) };
  }

  it('shows the totals to organization-wide users', () => {
    const { fixture, http } = setUp();
    http.expectOne('/api/v1/organization/overview').flush({
      branchCount: 3,
      activeBranchCount: 2,
      userCount: 7,
      branches: [],
    });
    fixture.detectChanges();
    const totals = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.total strong')];
    expect(totals.map((t) => t.textContent)).toEqual(['3', '2', '7']);
  });

  it('sends branch-only users to Branches', async () => {
    const { fixture, http } = setUp();
    http
      .expectOne('/api/v1/organization/overview')
      .flush(
        { code: 'organization.overview.organization_wide_only' },
        { status: 403, statusText: 'Forbidden' },
      );
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-load-failed')).toBeNull();
    await TestBed.inject(Router).navigated;
    await new Promise((r) => setTimeout(r));
    expect(TestBed.inject(Router).url).toBe('/organization/branches');
  });

  it('says that it loads, that it could not be loaded, and loads it again', () => {
    const { fixture, http } = setUp();
    const el = fixture.nativeElement as HTMLElement;
    const url = '/api/v1/organization/overview';
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    http.expectOne(url).flush(null, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.querySelector('[role=alert]')?.textContent).toBe('common.loadFailed');

    el.querySelector<HTMLElement>('app-load-failed button')!.click();
    fixture.detectChanges();
    expect(el.querySelector('app-load-failed')).toBeNull();
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    http.expectOne(url).flush({ branchCount: 3, activeBranchCount: 2, userCount: 7, branches: [] });
    fixture.detectChanges();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.querySelector('.total strong')?.textContent).toBe('3');
  });

  it('waits for nothing without the permission to read it', () => {
    const { fixture, http } = setUp(false);
    http.expectNone(() => true);
    expect(fixture.nativeElement.querySelector('app-skeleton, app-load-failed')).toBeNull();
  });
});
