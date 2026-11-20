import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { APP_CONFIG } from '../config/app-config';
import { LanguageService } from '../i18n/language.service';
import { CompanyBrandingService } from './company-branding.service';

describe('CompanyBrandingService', () => {
  const code = signal<'ar' | 'en'>('en');

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: LanguageService, useValue: { code } },
      ],
    });
  });

  it('loads the public profile and names the company in the current language', async () => {
    const branding = TestBed.inject(CompanyBrandingService);
    const loaded = branding.load();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/organization/company/public')
      .flush({ code: 'RAIS', nameAr: 'رواد', nameEn: 'Rowad', logoVersion: 'abc' });
    await loaded;

    expect(branding.name()).toBe('Rowad');
    code.set('ar');
    expect(branding.name()).toBe('رواد');
    expect(branding.logoUrl()).toBe('/api/v1/organization/company/logo?v=abc');
  });

  it('keeps the app name when the profile cannot be loaded', async () => {
    const branding = TestBed.inject(CompanyBrandingService);
    const loaded = branding.load();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/organization/company/public')
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await loaded;

    expect(branding.name()).toBeNull();
    expect(branding.logoUrl()).toBeNull();
  });

  it('applies a saved profile at once, and drops the logo when it is removed', () => {
    const branding = TestBed.inject(CompanyBrandingService);
    code.set('en');
    branding.apply({ nameAr: 'أ', nameEn: 'New name', logoVersion: 'v2' });
    expect(branding.name()).toBe('New name');
    expect(branding.logoUrl()).toContain('v=v2');

    branding.apply({ nameAr: 'أ', nameEn: 'New name', logoVersion: null });
    expect(branding.logoUrl()).toBeNull();
  });
});
