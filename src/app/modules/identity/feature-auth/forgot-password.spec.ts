import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG } from '@core';
import { ForgotPassword } from './forgot-password';
import { canBePressed, expectFocusOn, expectFocusWaitsOn } from '@shared/testing';

describe('ForgotPassword', () => {
  function open(email: string) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [
        ForgotPassword,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    const fixture = TestBed.createComponent(ForgotPassword);
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#email');
    input.value = email;
    input.dispatchEvent(new Event('input'));
    return fixture;
  }
  const sent = () =>
    TestBed.inject(HttpTestingController).expectOne('/api/v1/identity/auth/forgot-password');

  function submit(email: string): string {
    const fixture = open(email);
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    sent().flush(null, { status: 202, statusText: 'Accepted' });
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('shows the same confirmation for a known and an unknown email', () => {
    const known = submit('sara@demo.masara.local');
    const unknown = submit('nobody@masara.test');

    expect(known).toContain('identity.forgot.sent');
    expect(known).toBe(unknown);
  });

  it('is sent once, and keeps the focus on the button when it could not be', async () => {
    const fixture = open('sara@demo.masara.local');
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[type=submit]',
    )!;
    const name = button.textContent.trim();
    button.focus();
    button.click();
    await fixture.whenStable();
    expectFocusWaitsOn(name);
    button.click();
    sent().flush(null, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    expect(canBePressed(expectFocusOn(name))).toBe(true);
  });
});
