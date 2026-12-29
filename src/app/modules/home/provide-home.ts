import { EnvironmentProviders, inject, provideEnvironmentInitializer } from '@angular/core';
import { map } from 'rxjs';
import { AuthService, BranchContextService, NavBadgesService } from '@core';
import { HomeApi } from './data-access/home.api';
import { homeLayout } from './data-access/layout';
import { badgeCounts } from './data-access/view';

/**
 * Teaches the menu how to reload its counts away from the home page (review 2026-12-11, finding 6): the same reads
 * as the home page.
 */
export function provideHomeBadges(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const api = inject(HomeApi);
    const auth = inject(AuthService);
    const context = inject(BranchContextService);
    inject(NavBadgesService).register(() => {
      const layout = homeLayout(auth);
      return (layout === 'parent' ? api.parent() : api.staff()).pipe(
        map((data) => badgeCounts(data, context)),
      );
    });
  });
}
