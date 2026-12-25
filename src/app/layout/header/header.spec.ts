import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService, BranchContextService, LanguageService } from '@core';
import { Header } from './header';

describe('Header', () => {
  it('names the button of the user menu by the name it shows, not by the initials', () => {
    TestBed.configureTestingModule({
      imports: [
        Header,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LanguageService, useValue: { code: signal('en') } },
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
            user: signal({ fullName: 'Sara Ali', email: 's@x.test', mustChangePassword: true }),
            hasBothPortals: signal(false),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button.user')!;
    expect(button.hasAttribute('aria-label')).toBe(false);
    button.querySelectorAll('[aria-hidden="true"]').forEach((e) => e.remove());
    expect(button.textContent!.trim()).toBe('Sara Ali');
  });
});
