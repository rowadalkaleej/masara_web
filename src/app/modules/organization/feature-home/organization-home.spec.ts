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
  function setUp() {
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
          useValue: { accessToken: () => null, hasPermission: () => true },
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
    const { http } = setUp();
    http
      .expectOne('/api/v1/organization/overview')
      .flush(
        { code: 'organization.overview.organization_wide_only' },
        { status: 403, statusText: 'Forbidden' },
      );
    await TestBed.inject(Router).navigated;
    await new Promise((r) => setTimeout(r));
    expect(TestBed.inject(Router).url).toBe('/organization/branches');
  });
});
