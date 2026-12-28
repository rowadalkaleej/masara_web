import { TestBed } from '@angular/core/testing';
import { MatIconTestingModule } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService, BranchContextService } from '@core';
import { ConfigurationHome } from './configuration-home';

describe('ConfigurationHome', () => {
  it.each([
    ['who may close it', ['configuration.guardian_portal.manage'], 1],
    ['nobody else', ['configuration.settings.view', 'configuration.history.view'], 0],
  ])('leads to the Guardian portal for %s', (_, held, links) => {
    TestBed.configureTestingModule({
      imports: [
        MatIconTestingModule,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { hasPermission: (p: string) => held.includes(p) } },
        { provide: BranchContextService, useValue: { activeBranchId: () => null } },
      ],
    });
    const fixture = TestBed.createComponent(ConfigurationHome);
    fixture.detectChanges();
    const found = (fixture.nativeElement as HTMLElement).querySelectorAll(
      'a[href="/configuration/guardian-portal"]',
    );
    expect(found).toHaveLength(links);
  });
});
