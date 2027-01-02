import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, AuthService, provideHttp, provideTheme } from '@core';
import { expectFocusOn } from '@shared/testing';
import { BranchesList } from './branches-list';

const riyadh = {
  id: 'b1',
  code: 'RUH',
  nameAr: 'الرياض',
  nameEn: 'Riyadh',
  city: 'Riyadh',
  managerName: null,
  managerNameEn: null,
  isActive: true,
};

describe('BranchesList', () => {
  it('gives the focus back to the menu of the row after a question asked from it', async () => {
    TestBed.configureTestingModule({
      imports: [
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
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: {
            accessToken: () => null,
            permissions: () => new Set(),
            hasPermission: () => true,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(BranchesList);
    await fixture.whenStable();
    const http = TestBed.inject(HttpTestingController);
    // The page waits a moment before it asks.
    const list = await vi.waitFor(() =>
      http.expectOne((r) => r.url === '/api/v1/organization/branches'),
    );
    list.flush({ items: [riyadh], page: 1, pageSize: 20, totalCount: 1 });
    await fixture.whenStable();
    const menu = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      'button[aria-label="common.actions · الرياض"]',
    )!;
    menu.focus();
    menu.click();
    await fixture.whenStable();
    document.querySelector<HTMLElement>('[mat-menu-item]')!.click();
    await fixture.whenStable();
    [...document.querySelectorAll<HTMLElement>('mat-dialog-actions button')]
      .find((b) => b.textContent.includes('common.cancel'))!
      .click();
    await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).toBeNull());
    expect(expectFocusOn('common.actions · الرياض')).toBe(menu);
  });
});
