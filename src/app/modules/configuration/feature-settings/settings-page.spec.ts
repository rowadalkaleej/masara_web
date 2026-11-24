import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, provideHttp, provideTheme } from '@core';
import { ConfirmService } from '@shared';
import { of } from 'rxjs';
import { SettingRow } from '../data-access/models';
import { SettingsPage } from './settings-page';

export function row(overrides: Partial<SettingRow> = {}): SettingRow {
  return {
    key: 'localization.defaultLanguage',
    category: 'localization',
    valueType: 'language',
    constraints: {
      min: null,
      max: null,
      allowedValues: ['ar', 'en'],
      maxLength: null,
      isRequired: true,
    },
    value: 'ar',
    source: 'company',
    inheritedValue: 'ar',
    inheritedFrom: 'company',
    isOverridden: false,
    canEdit: true,
    readOnlyReason: null,
    isSensitive: false,
    ignoredOverride: false,
    version: 0,
    ...overrides,
  };
}

describe('SettingsPage', () => {
  function setUp(level: 'global' | 'company' | 'branch', branchId?: string) {
    const granted = signal(new Set(['configuration.settings.view', 'configuration.history.view']));
    const confirm = { ask: vi.fn().mockResolvedValue(true) };
    const dialog = { open: vi.fn() };
    TestBed.configureTestingModule({
      imports: [
        SettingsPage,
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
            permissions: granted.asReadonly(),
            hasPermission: (p: string) => granted().has(p),
          },
        },
        { provide: ConfirmService, useValue: confirm },
        { provide: MatDialog, useValue: dialog },
      ],
    });
    const fixture = TestBed.createComponent(SettingsPage);
    fixture.componentRef.setInput('level', level);
    if (branchId) {
      fixture.componentRef.setInput('branchId', branchId);
    }
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    return { fixture, http, confirm, dialog, el: fixture.nativeElement as HTMLElement };
  }

  const card = (el: HTMLElement, key: string) =>
    el.querySelector(`[data-key="${key}"]`) as HTMLElement;

  it('reads the branch level and shows source, state and read-only reasons', () => {
    const { fixture, http, el } = setUp('branch', 'b1');
    http.expectOne('/api/v1/configuration/settings/branches/b1').flush([
      row(),
      row({
        key: 'security.lockout.maxFailedAttempts',
        category: 'security',
        valueType: 'integer',
        value: 5,
        source: 'default',
        canEdit: false,
        readOnlyReason: 'notOverridable',
      }),
    ]);
    fixture.detectChanges();

    const language = card(el, 'localization.defaultLanguage');
    expect(language.textContent).toContain('configuration.source.company');
    expect(language.textContent).toContain('configuration.state.inherited');
    expect(language.textContent).toContain('configuration.actions.customize');
    expect(el.querySelectorAll('[role="tab"]').length).toBe(2);
  });

  it('shows a read-only reason instead of actions', async () => {
    const { fixture, http, el } = setUp('company');
    http
      .expectOne('/api/v1/configuration/settings/company')
      .flush([row({ canEdit: false, readOnlyReason: 'noPermission', category: 'localization' })]);
    fixture.detectChanges();

    const language = card(el, 'localization.defaultLanguage');
    expect(language.textContent).toContain('configuration.readOnly.noPermission');
    expect(language.querySelector('button')).toBeNull();
  });

  it('restores the inherited value with DELETE after confirming', async () => {
    const { fixture, http, el, confirm } = setUp('branch', 'b1');
    http
      .expectOne('/api/v1/configuration/settings/branches/b1')
      .flush([row({ isOverridden: true, value: 'en', source: 'branch', version: 9 })]);
    fixture.detectChanges();

    const restore = [...card(el, 'localization.defaultLanguage').querySelectorAll('button')].find(
      (b) => b.textContent!.includes('configuration.actions.restore'),
    )!;
    restore.click();
    await fixture.whenStable();

    expect(confirm.ask).toHaveBeenCalled();
    const req = http.expectOne(
      '/api/v1/configuration/settings/localization.defaultLanguage/branches/b1',
    );
    expect(req.request.method).toBe('DELETE');
    req.flush(row());
    fixture.detectChanges();
    expect(card(el, 'localization.defaultLanguage').textContent).toContain(
      'configuration.state.inherited',
    );
  });

  it('reloads the rows when the editor reports a conflict', () => {
    const { fixture, http, el, dialog } = setUp('company');
    dialog.open.mockReturnValue({ afterClosed: () => of(null) });
    http.expectOne('/api/v1/configuration/settings/company').flush([row()]);
    fixture.detectChanges();

    (card(el, 'localization.defaultLanguage').querySelector('button') as HTMLButtonElement).click();

    expect(dialog.open).toHaveBeenCalled();
    http.expectOne('/api/v1/configuration/settings/company').flush([row()]);
  });

  it('explains when company settings need company-wide access', () => {
    const { fixture, http, el } = setUp('company');
    http
      .expectOne('/api/v1/configuration/settings/company')
      .flush(
        { code: 'configuration.settings.company_wide_only' },
        { status: 403, statusText: 'Forbidden' },
      );
    fixture.detectChanges();

    expect(el.textContent).toContain('configuration.problems.companyWideOnly');
  });
});
