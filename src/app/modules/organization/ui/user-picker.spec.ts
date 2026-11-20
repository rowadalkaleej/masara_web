import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG } from '@core';
import { PICKER_DEBOUNCE_MS, UserPicker } from './user-picker';

describe('UserPicker', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('waits for typing to pause, then searches active users once', () => {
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
    const input = (fixture.nativeElement as HTMLElement).querySelector('input')!;

    for (const value of ['s', 'sa', 'sar']) {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      vi.advanceTimersByTime(PICKER_DEBOUNCE_MS / 2);
    }
    http.expectNone(() => true);

    vi.advanceTimersByTime(PICKER_DEBOUNCE_MS);
    const req = http.expectOne((r) => r.url === '/api/v1/identity/users');
    expect(req.request.params.get('search')).toBe('sar');
    expect(req.request.params.get('status')).toBe('active');
    req.flush({ items: [], page: 1, pageSize: 10, totalCount: 0 });
    http.verify();
  });
});
