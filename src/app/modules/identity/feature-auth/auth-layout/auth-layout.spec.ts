import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthLayout } from './auth-layout';

describe('AuthLayout', () => {
  it.each([
    ['ar', 'en'],
    ['en', 'ar'],
  ])('on a page in %s, the button to the other language is read in %s', (page, other) => {
    TestBed.configureTestingModule({
      imports: [
        AuthLayout,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: LanguageService, useValue: { code: signal(page) } },
      ],
    });
    const fixture = TestBed.createComponent(AuthLayout);
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button.lang')!;
    expect(button.getAttribute('lang')).toBe(other);
  });
});
