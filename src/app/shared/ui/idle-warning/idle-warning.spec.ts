import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService, IdleWatch } from '@core';
import ar from '../../../../../public/i18n/ar.json';
import en from '../../../../../public/i18n/en.json';
import { ConfirmDialog } from '../confirm-dialog/confirm-dialog';
import { IdleWarning } from './idle-warning';

describe('IdleWarning', () => {
  const warning = signal<number | null>(null);
  const isAuthenticated = signal(true);
  const stay = vi.fn();

  function create(lang: 'ar' | 'en' = 'en') {
    warning.set(null);
    isAuthenticated.set(true);
    stay.mockReset();
    TestBed.configureTestingModule({
      imports: [
        IdleWarning,
        TranslocoTestingModule.forRoot({
          langs: { ar, en },
          translocoConfig: { availableLangs: ['ar', 'en'], defaultLang: lang },
        }),
      ],
      providers: [
        { provide: IdleWatch, useValue: { warning, stay } },
        { provide: AuthService, useValue: { isAuthenticated } },
      ],
    });
    const fixture = TestBed.createComponent(IdleWarning);
    fixture.detectChanges();
    return fixture;
  }

  const dialog = () => document.querySelector<HTMLElement>('[role=alertdialog]');

  it.each([
    ['en', en],
    ['ar', ar],
  ] as const)('counts down and offers to stay (%s)', async (lang, texts) => {
    const fixture = create(lang);
    expect(dialog()).toBeNull();
    warning.set(Date.now() + 65_000);
    await fixture.whenStable();
    expect(dialog()?.textContent).toContain(texts.auth.idleTitle);
    expect(dialog()?.textContent).toContain('1:05');
    dialog()!.querySelector('button')!.click();
    expect(stay).toHaveBeenCalledOnce();

    warning.set(null);
    await fixture.whenStable();
    await vi.waitFor(() => expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(0));
  });

  it('closes every dialog when the session ends', async () => {
    const fixture = create();
    const dialogs = TestBed.inject(MatDialog);
    const data = { title: 'a', message: 'b', accept: 'c', cancel: 'd', danger: false };
    dialogs.open(ConfirmDialog, { data, disableClose: true });
    expect(dialogs.openDialogs).toHaveLength(1);
    isAuthenticated.set(false);
    await fixture.whenStable();
    await vi.waitFor(() => expect(dialogs.openDialogs).toHaveLength(0));
  });
});
