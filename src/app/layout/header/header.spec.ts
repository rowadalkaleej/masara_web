import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService, BranchContextService, LanguageService } from '@core';
import { Header } from './header';

describe('Header', () => {
  function open(
    language: 'ar' | 'en' = 'en',
    name: object = { fullName: 'Sara Ali' },
  ): HTMLElement {
    TestBed.configureTestingModule({
      imports: [
        Header,
        TranslocoTestingModule.forRoot({
          langs: { ar: {}, en: {} },
          translocoConfig: { availableLangs: ['ar', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: BranchContextService,
          useValue: {
            branches: signal([]),
            activeBranch: signal(null),
            activeBranchId: signal(null),
          },
        },
        {
          provide: AuthService,
          // Without the bell, which has requests of its own.
          useValue: {
            user: signal({ ...name, email: 's@x.test', mustChangePassword: true }),
            hasBothPortals: signal(false),
          },
        },
      ],
    });
    void TestBed.inject(LanguageService).use(language);
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it.each([
    ['ar', 'en'],
    ['en', 'ar'],
  ] as const)('on a page in %s, the button to the other language is read in %s', (page, other) => {
    expect(open(page).querySelector('button.lang')!.getAttribute('lang')).toBe(other);
  });

  it('names the button of the user menu by the name it shows, not by the initials', () => {
    const button = open().querySelector('button.user')!;
    expect(button.hasAttribute('aria-label')).toBe(false);
    button.querySelectorAll('[aria-hidden="true"]').forEach((e) => e.remove());
    expect(button.textContent!.trim()).toBe('Sara Ali');
  });

  it.each([
    ['en', 'Huda Saleh', 'HS'],
    ['ar', 'هدى صالح', 'هص'],
  ] as const)(
    'on a page in %s, names the user and their initials as %s',
    (page, name, initials) => {
      const el = open(page, { fullName: 'هدى صالح', fullNameEn: 'Huda Saleh' });
      expect(el.querySelector('.user-name')!.textContent!.trim()).toBe(name);
      expect(el.querySelector('.avatar')!.textContent!.trim()).toBe(initials);
    },
  );
});
