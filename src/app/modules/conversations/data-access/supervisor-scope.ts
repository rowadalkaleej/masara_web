import { Injectable, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { AuthService, BranchContextService } from '@core';
import { catchError, of, switchMap } from 'rxjs';
import { ConversationsApi } from './conversations.api';
import { CP } from './permissions';

/**
 * Whether the signed-in user is a Supervisor, and of the active branch (the Head Supervisor is, of every branch). No
 * permission says so: administrators hold every code and supervise no branch. Asked only for users who may
 * see the branch's students, and again whenever their branches are reloaded.
 */
@Injectable({ providedIn: 'root' })
export class SupervisorScope {
  private readonly api = inject(ConversationsApi);
  private readonly auth = inject(AuthService);
  private readonly context = inject(BranchContextService);

  private readonly scope = toSignal(
    toObservable(
      computed(() => (this.auth.hasPermission(CP.studentsView) ? this.context.branches() : null)),
    ).pipe(
      switchMap((branches) =>
        branches ? this.api.mySpecialEducationScope().pipe(catchError(() => of(null))) : of(null),
      ),
    ),
    { initialValue: null },
  );

  /** The Head Supervisor, or a Supervisor of any branch. */
  readonly isSupervisor = computed(() => {
    const scope = this.scope();
    return !!scope && (scope.isHeadSupervisor || scope.supervisorBranches.length > 0);
  });

  readonly supervisesActiveBranch = computed(() => {
    const scope = this.scope();
    const active = this.context.activeBranchId();
    return (
      !!scope && (scope.isHeadSupervisor || scope.supervisorBranches.some((b) => b.id === active))
    );
  });
}
