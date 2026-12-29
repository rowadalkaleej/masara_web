import { TestBed } from '@angular/core/testing';
import { AuthService, BranchContextService, NavBadgesService, Portal } from '@core';
import { EMPTY } from 'rxjs';
import { HomeApi } from './data-access/home.api';
import { HP } from './data-access/permissions';
import { provideHomeBadges } from './provide-home';

describe('provideHomeBadges', () => {
  it.each<[string, Portal | null, 'parent' | 'staff']>([
    ['in the Guardian portal', 'guardian', 'parent'],
    ['in the Staff portal', 'staff', 'staff'],
    ['with an older API, by permission', null, 'parent'],
  ])('reads what the home page reads %s', (_, portal, read) => {
    const api = { parent: vi.fn(() => EMPTY), staff: vi.fn(() => EMPTY) };
    TestBed.configureTestingModule({
      providers: [
        { provide: HomeApi, useValue: api },
        { provide: BranchContextService, useValue: {} },
        {
          provide: AuthService,
          useValue: { portal: () => portal, hasPermission: (p: string) => p === HP.myChildren },
        },
        provideHomeBadges(),
      ],
    });
    TestBed.inject(NavBadgesService).refresh(true);
    expect(api[read]).toHaveBeenCalledTimes(1);
    expect(api[read === 'parent' ? 'staff' : 'parent']).not.toHaveBeenCalled();
  });
});
