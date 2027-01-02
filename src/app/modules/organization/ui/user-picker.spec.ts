import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG, LanguageService } from '@core';
import { UserPicker } from './user-picker';

/** How long typing must pause before the API is asked. */
const PICKER_DEBOUNCE_MS = 250;

describe('UserPicker', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup() {
    TestBed.configureTestingModule({
      imports: [
        UserPicker,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    const fixture = TestBed.createComponent(UserPicker);
    fixture.componentRef.setInput('label', 'Manager');
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input')!;
    return {
      ...{ el, http, input },
      type: (value: string, pause: number) => {
        input.dispatchEvent(new Event('focusin'));
        input.value = value;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        vi.advanceTimersByTime(pause);
        fixture.detectChanges();
      },
      asked: () => http.expectOne((r) => r.url === '/api/v1/identity/users'),
      show: () => fixture.detectChanges(),
      options: () => [...document.querySelectorAll('mat-option')].map((o) => o.textContent.trim()),
    };
  }
  const page = (...items: unknown[]) => ({
    items,
    page: 1,
    pageSize: 10,
    totalCount: items.length,
  });

  it('waits for typing to pause, then searches active users once', () => {
    const { http, type, asked } = setup();
    for (const value of ['s', 'sa', 'sar']) type(value, PICKER_DEBOUNCE_MS / 2);
    http.expectNone(() => true);

    vi.advanceTimersByTime(PICKER_DEBOUNCE_MS);
    const req = asked();
    expect(req.request.params.get('search')).toBe('sar');
    expect(req.request.params.get('status')).toBe('active');
    req.flush(page());
    http.verify();
  });

  it('says that there is no match only once that was answered', () => {
    const { type, asked, show, options } = setup();
    type('sar', 0);
    expect(options()).toEqual(['common.searching']);
    type('sara', PICKER_DEBOUNCE_MS);
    expect(options()).toEqual(['common.searching']);
    asked().flush(page());
    show();
    expect(options()).toEqual(['organization.pickers.noMatch']);
  });

  it('marks a name in the other language, in the list and once it is chosen', () => {
    const { el, input, type, asked, show } = setup();
    void TestBed.inject(LanguageService).use('en');
    type('sar', PICKER_DEBOUNCE_MS);
    asked().flush(page({ id: 'u1', fullName: 'سارة', email: 'sara@demo.masara.local' }));
    show();
    expect(document.querySelector('mat-option [lang=ar]')!.textContent).toBe('سارة');
    document.querySelector<HTMLElement>('mat-option')!.click();
    show();
    expect(input.value).toBe('سارة');
    expect(el.querySelector('input')!.lang).toBe('ar');
  });

  it('names a user in the language of the app, in the list and once they are chosen', () => {
    const { input, type, asked, show, options } = setup();
    void TestBed.inject(LanguageService).use('en');
    type('sar', PICKER_DEBOUNCE_MS);
    const sara = { id: 'u1', fullName: 'سارة', fullNameEn: 'Sara', email: '@' };
    asked().flush(page(sara));
    show();
    expect(options()).toEqual(['Sara@']);
    document.querySelector<HTMLElement>('mat-option')!.click();
    show();
    expect(input.value).toBe('Sara');
  });

  it('offers nobody while another text is searched, nor for one letter', () => {
    const { type, asked, show, options } = setup();
    const sara = { id: 'u1', fullName: 'Sara', email: 'sara@demo.masara.local' };
    type('sar', PICKER_DEBOUNCE_MS);
    asked().flush(page(sara));
    show();
    expect(options()).toEqual(['Sarasara@demo.masara.local']);
    type('sam', 0);
    expect(options()).toEqual(['common.searching']);
    type('s', 0);
    expect(options()).toEqual([]);
  });

  it('says that the search failed, never that there is no match, and searches again', () => {
    const { el, input, type, asked, show, options } = setup();
    type('sara', PICKER_DEBOUNCE_MS);
    asked().flush(null, { status: 503, statusText: 'Unavailable' });
    show();
    expect(el.querySelector('[role=alert]')?.textContent).toBe('common.loadFailed');
    expect(options()).toEqual([]);

    el.querySelector<HTMLElement>('app-load-failed button')!.click();
    show();
    expect(document.activeElement).toBe(input);
    expect(el.querySelector('[role=alert]')).toBeNull();
    asked().flush(page({ id: 'u1', fullName: 'Sara', email: 'sara@demo.masara.local' }));
    show();
    expect(options()).toEqual(['Sarasara@demo.masara.local']);
  });
});
