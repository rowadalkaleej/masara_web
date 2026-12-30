import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService, BranchContextService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { NEVER } from 'rxjs';
import { HomeApi } from '../data-access/home.api';
import { HomePage } from './home-page';

describe('the home page', () => {
  it('draws grey lines until its tasks are read, and says to a screen reader that it loads', async () => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: HomeApi, useValue: { staff: () => NEVER, parent: () => NEVER } },
        {
          provide: AuthService,
          useValue: {
            portal: () => 'staff',
            hasPermission: () => false,
            user: () => ({ fullName: 'منى', fullNameEn: 'Mona' }),
          },
        },
        {
          provide: BranchContextService,
          useValue: {
            branches: signal([]),
            activeBranch: signal(null),
            activeBranchId: signal(null),
            holdsRole: () => false,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(HomePage);
    await fixture.whenStable();
    const skeleton = (fixture.nativeElement as HTMLElement).querySelector('app-skeleton')!;
    expect(skeleton.querySelector('[role=status]')!.textContent).toBe('common.loading');
  });
});
