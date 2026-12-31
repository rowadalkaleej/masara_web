import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, provideHttp, provideTheme } from '@core';
import { SecurityEvents } from './security-events';

describe('SecurityEvents', () => {
  async function open() {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    const fixture = TestBed.createComponent(SecurityEvents);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const type = async (id: string, text: string) => {
      const field = el.querySelector<HTMLInputElement>(`#${id}`)!;
      field.value = text;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      await fixture.whenStable();
    };
    const textOf = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!.value;
    return { fixture, el, type, textOf, http: TestBed.inject(HttpTestingController) };
  }

  it.each(['events-from', 'events-to'])(
    'keeps what is typed in %s while a date is corrected',
    async (id) => {
      const { type, textOf } = await open();
      await type(id, '01/03/2026');
      await type(id, '01/03/202');
      expect(textOf(id)).toBe('01/03/202');
      await type(id, '01/03/2025');
      expect(textOf(id)).toBe('01/03/2025');
    },
  );

  it('gives the focus to the first filter when "Clear" goes away with the filters', async () => {
    const { fixture, el, type } = await open();
    await type('events-from', '01/03/2026');
    const clear = [...el.querySelectorAll('button')].find((b) =>
      b.textContent.includes('identity.events.clear'),
    )!;
    clear.focus();
    clear.click();
    await fixture.whenStable();
    expect(clear.isConnected).toBe(false);
    expect(document.activeElement).toBe(el.querySelector('app-list-select [role="combobox"]'));
  });
});
