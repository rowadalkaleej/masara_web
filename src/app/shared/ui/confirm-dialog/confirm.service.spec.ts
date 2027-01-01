import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { LanguageService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { ConfirmService } from './confirm.service';

describe('a question before something is done', () => {
  it('has the name in it as an element of its own, with its language', async () => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: { remove: 'Remove {{name}}?', gone: '{{name}} goes away.' } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }],
    });
    await TestBed.inject(LanguageService).use('en');
    const answer = TestBed.inject(ConfirmService).ask({
      titleKey: 'remove',
      messageKey: 'gone',
      params: { name: 'سارة' },
    });
    const dialog = () => document.querySelector<HTMLElement>('app-confirm-dialog')!;
    await vi.waitFor(() => expect(dialog()?.textContent).toContain('سارة'));
    expect(dialog().querySelector('h2')!.textContent).toBe('Remove سارة?');
    expect(dialog().querySelector('mat-dialog-content')!.textContent).toBe('سارة goes away.');
    const names = [...dialog().querySelectorAll('bdi')].map((b) => [b.textContent, b.lang]);
    expect(names).toEqual([
      ['سارة', 'ar'],
      ['سارة', 'ar'],
    ]);
    dialog().querySelectorAll('button')[1].click();
    expect(await answer).toBe(true);
  });
});
