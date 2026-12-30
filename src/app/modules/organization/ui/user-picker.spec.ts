import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG } from '@core';
import { PICKER_DEBOUNCE_MS, UserPicker } from './user-picker';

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
    expect(options()).toEqual([]);
    type('sara', PICKER_DEBOUNCE_MS);
    expect(options()).toEqual(['common.loading']);
    asked().flush(page());
    show();
    expect(options()).toEqual(['organization.pickers.noMatch']);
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
