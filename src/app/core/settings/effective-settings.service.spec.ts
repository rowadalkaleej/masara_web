import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { AuthService } from '../auth/auth.service';
import { BranchContextService } from '../branch/branch-context.service';
import { APP_CONFIG } from '../config/app-config';
import { LanguageService } from '../i18n/language.service';
import { EffectiveSettingsService } from './effective-settings.service';

describe('EffectiveSettingsService', () => {
  function setUp(stored: boolean) {
    const permissions = signal<ReadonlySet<string>>(new Set());
    const active = signal<string | null>(null);
    const language = {
      hasStoredChoice: () => stored,
      applyDefault: vi.fn().mockResolvedValue(undefined),
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: { permissions, isAuthenticated: () => permissions().size > 0 },
        },
        { provide: BranchContextService, useValue: { activeBranchId: active } },
        { provide: LanguageService, useValue: language },
      ],
    });
    const service = TestBed.inject(EffectiveSettingsService);
    const http = TestBed.inject(HttpTestingController);
    return { service, http, permissions, active, language };
  }

  it('loads after sign-in and again on every branch switch', () => {
    const { service, http, permissions, active } = setUp(true);
    TestBed.tick();
    http.expectNone('/api/v1/configuration/settings/effective');

    permissions.set(new Set(['configuration.settings.view']));
    TestBed.tick();
    http
      .expectOne('/api/v1/configuration/settings/effective')
      .flush({ 'localization.timeZone': 'Asia/Dubai', 'localization.calendar': 'hijri' });
    expect(service.timeZone()).toBe('Asia/Dubai');
    expect(service.calendar()).toBe('hijri');
    expect(service.dateFormat()).toBe('dd/MM/yyyy');
    expect(service.showReviewBadges()).toBe(true);

    active.set('jed');
    TestBed.tick();
    http
      .expectOne('/api/v1/configuration/settings/effective')
      .flush({ 'localization.timeZone': 'UTC', 'catalog.showReviewBadges': false });
    expect(service.timeZone()).toBe('UTC');
    expect(service.showReviewBadges()).toBe(false);
  });

  it("applies the organization's default language on a first visit only", async () => {
    const first = setUp(false);
    const loaded = first.service.loadPublic();
    first.http
      .expectOne('/api/v1/configuration/settings/public')
      .flush({ 'localization.defaultLanguage': 'en' });
    await loaded;
    expect(first.language.applyDefault).toHaveBeenCalledWith('en');
  });

  it('keeps the language a returning visitor already has', async () => {
    const returning = setUp(true);
    await returning.service.loadPublic();
    returning.http.expectNone('/api/v1/configuration/settings/public');
  });
});
