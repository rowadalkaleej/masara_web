import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { APP_CONFIG } from '@core';
import { ForgotPassword } from './forgot-password';

describe('ForgotPassword', () => {
  async function submit(email: string): Promise<string> {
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
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/identity/auth/forgot-password')
      .flush(null, { status: 202, statusText: 'Accepted' });
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('shows the same confirmation for a known and an unknown email', async () => {
    const known = await submit('sara@demo.masara.local');
    const unknown = await submit('nobody@masara.test');

    expect(known).toContain('identity.forgot.sent');
    expect(known).toBe(unknown);
  });
});
