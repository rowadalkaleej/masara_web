import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG } from '@core';
import { BranchPicker } from './branch-picker';

/** How long typing must pause before the API is asked. */
const PICKER_DEBOUNCE_MS = 250;

describe('BranchPicker', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup() {
    TestBed.configureTestingModule({
      imports: [
        BranchPicker,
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
    const fixture = TestBed.createComponent(BranchPicker);
    fixture.componentRef.setInput('label', 'Branch');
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
      asked: () => http.expectOne((r) => r.url === '/api/v1/organization/branches'),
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

  it('says that there is no match only once that was answered', () => {
    const { type, asked, show, options } = setup();
    type('', 0);
    expect(options()).toEqual(['common.searching']);
    asked().flush(page());
    type('riy', PICKER_DEBOUNCE_MS);
    expect(options()).toEqual(['common.searching']);
    const req = asked();
    expect(req.request.params.get('search')).toBe('riy');
    expect(req.request.params.get('status')).toBe('active');
    req.flush(page());
    show();
    expect(options()).toEqual(['organization.pickers.noMatch']);
    type('ri', 0);
    expect(options()).toEqual(['common.searching']);
  });

  it('says that the search failed, never that there is no match, and searches again', () => {
    const { el, input, type, asked, show, options } = setup();
    asked().flush(page());
    type('riy', PICKER_DEBOUNCE_MS);
    asked().flush(null, { status: 503, statusText: 'Unavailable' });
    show();
    expect(el.querySelector('[role=alert]')?.textContent).toBe('common.loadFailed');
    expect(options()).toEqual([]);

    el.querySelector<HTMLElement>('app-load-failed button')!.click();
    show();
    expect(document.activeElement).toBe(input);
    expect(el.querySelector('[role=alert]')).toBeNull();
    asked().flush(page({ id: 'b1', code: 'RUH', nameAr: 'الرياض', nameEn: 'Riyadh' }));
    show();
    expect(options()).toEqual(['RUH الرياض']);
  });
});
