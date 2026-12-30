import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { catchError, filter, map, of, scan, switchMap } from 'rxjs';
import { AuthService } from './auth.service';

/**
 * What the signed-in user may do in the whole organization. The permissions of the active branch do not tell: what a role in that branch
 * alone gives is among them too. So the API is asked without a branch, once something needs to know, and again whenever the permissions are
 * read again. After a failure it is asked again on the next page.
 */
@Injectable({ providedIn: 'root' })
export class OrganizationWidePermissions {
  private readonly auth = inject(AuthService);
  private readonly userId = computed(() => this.auth.user()?.id ?? null);

  /** How often a page was opened after the API could not be asked. */
  private readonly retries = signal(0);
  /**
   * Another one each time the permissions are read, or a page is opened after a failure. Without an active branch, or any permission in it, there
   * is nothing to ask.
   */
  private readonly question = computed(() => {
    this.retries();
    const userId = this.userId();
    const isOfBranch = !!this.auth.permissionsBranchId() && this.auth.permissions().size > 0;
    return userId && isOfBranch ? { userId } : null;
  });
  /** `held` is null when the API could not be asked and had not told before. */
  private readonly answer = toSignal(
    toObservable(this.question).pipe(
      switchMap((question) =>
        question
          ? this.auth.permissionsIn(null).pipe(
              map((held) => ({ ...question, held, failed: false })),
              catchError(() => of({ ...question, held: null, failed: true })),
            )
          : of(null),
      ),
      // What this user was told before stands while it cannot be read again.
      scan((before, now) =>
        now?.failed && before?.userId === now.userId ? { ...before, failed: true } : now,
      ),
    ),
    { initialValue: null },
  );

  constructor() {
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd && !!this.answer()?.failed),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.retries.update((n) => n + 1));
  }

  /**
   * Whether the user holds all of them. False until the API has answered. When it could not be asked they count as held: a failure is no
   * refusal, and the page behind an entry says what is wrong.
   */
  has(permissions: readonly string[]): boolean {
    if (!this.auth.permissionsBranchId()) return this.auth.hasPermission(permissions);
    const answer = this.answer();
    if (!answer || answer.userId !== this.userId()) return false;
    const { held } = answer;
    return !held || permissions.every((p) => held.has(p));
  }
}
