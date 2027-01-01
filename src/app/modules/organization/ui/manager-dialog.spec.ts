import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, LanguageService, provideHttp } from '@core';
import { tryToClose, canBePressed, expectFocusNotNowOn } from '@shared/testing';
import { ManagerDialog } from './manager-dialog';

describe('the dialog of the manager of a branch', () => {
  const overMockedApi = () => ({
    imports: [
      TranslocoTestingModule.forRoot({
        langs: { en: {} },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      }),
    ],
    providers: [
      provideHttp(),
      provideHttpClientTesting(),
      { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
    ],
  });

  it('names the manager in the language of the app', async () => {
    TestBed.configureTestingModule(overMockedApi());
    void TestBed.inject(LanguageService).use('en');
    const manager = { userId: 'u1', fullName: 'سارة', fullNameEn: 'Sara', isActive: true };
    TestBed.inject(MatDialog).open(ManagerDialog, { data: { id: 'b1', version: 3, manager } });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(document.querySelector<HTMLInputElement>('#manager')!.value).toBe('Sara');
  });

  it('stays open while it saves, and can be left when that failed', async () => {
    TestBed.configureTestingModule(overMockedApi());
    const manager = { userId: 'u1', fullName: 'Sara', email: 'sara@example.test', isActive: true };
    TestBed.inject(MatDialog).open(ManagerDialog, { data: { id: 'b1', version: 3, manager } });
    const settle = () => TestBed.inject(ApplicationRef).whenStable();
    await settle();
    const dialog = () => document.querySelector('app-manager-dialog');
    const save = dialog()!.querySelector<HTMLElement>('button[matbutton=filled]')!;
    expect(canBePressed(save)).toBe(true);
    const field = dialog()!.querySelector<HTMLInputElement>('#manager')!;
    field.value = 'Om';
    field.dispatchEvent(new Event('input'));
    await settle();
    save.focus();
    save.click();
    await settle();
    expectFocusNotNowOn('common.save', 'organization.manager.choose');
    dialog()!.querySelector<HTMLElement>('.clear')!.click();
    await settle();
    tryToClose();
    await settle();
    expect(dialog()).not.toBeNull();

    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.method !== 'GET')
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();
    tryToClose();
    await settle();
    expect(dialog()).toBeNull();
  });
});
