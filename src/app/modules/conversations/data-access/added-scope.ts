import { Injectable, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { BranchContextService, CARE_TEAM_ROLES } from '@core';
import { EMPTY, catchError, filter, map, of, startWith, switchMap } from 'rxjs';
import { ConversationsApi } from './conversations.api';

/**
 * Whether the signed-in user is in any conversation as an added care team member. No role or permission says so, so the
 * API is asked: only for teachers and specialists, who can be on a care team, and again each time they open
 * a page of the conversations, such as the one a notification says they were added to.
 */
@Injectable({ providedIn: 'root' })
export class AddedScope {
  private readonly api = inject(ConversationsApi);
  private readonly context = inject(BranchContextService);
  private readonly router = inject(Router);

  readonly isInAny = toSignal(
    toObservable(
      computed(() => {
        const branches = this.context.branches();
        const canBeAdded = branches.some((b) =>
          b.roles.some((r) => !!r.systemKey && CARE_TEAM_ROLES.includes(r.systemKey)),
        );
        return canBeAdded ? branches : null;
      }),
    ).pipe(
      switchMap((branches) =>
        branches
          ? this.router.events.pipe(
              filter((e) => e instanceof NavigationEnd && e.url.startsWith('/conversations/')),
              startWith(null),
              switchMap(() =>
                this.api.added({ page: 1, pageSize: 1 }, true).pipe(
                  map((page) => page.totalCount > 0),
                  // The last answer stands.
                  catchError(() => EMPTY),
                ),
              ),
            )
          : of(false),
      ),
    ),
    { initialValue: false },
  );
}
