import { Signal, computed, inject } from '@angular/core';
import { AuthService } from '@core';
import { Loaded } from '@shared';
import { ifAllowed } from '../data-access/answer';

/**
 * What the user may do with the student of a file. The API goes by their roles in the branch of the student, which can be another one
 * than the active branch, as after following the link to a brother. The page of the student makes it, in an injection context, and provides
 * it to its parts. Until the student and the roles there are known, and when they could not be read, it allows nothing.
 */
export class StudentPermissions {
  private readonly auth = inject(AuthService);

  /** The branch of the student when it is not the one whose permissions the app has already. */
  private readonly otherBranchId = computed(() => {
    const branchId = this.branchId();
    return branchId === this.auth.permissionsBranchId() ? null : branchId;
  });
  /** Read again whenever those of the active branch are: a role can have been given or ended. The API refuses a branch without one. */
  private readonly there = Loaded.following(
    () => {
      const branchId = this.otherBranchId();
      if (!branchId || !this.auth.isAuthenticated()) return null;
      this.auth.permissions();
      return ifAllowed(this.auth.permissionsIn(branchId));
    },
    this.otherBranchId,
    true,
  );
  /** Nothing is known of the roles there. */
  readonly failed = computed(() => this.there.failed() && !this.there.value());

  /** @param branchId The branch of the student, or null while there is none. */
  constructor(private readonly branchId: Signal<string | null>) {}

  has(permission: string): boolean {
    return this.hasAny([permission]);
  }

  /** At least one of them. */
  hasAny(permissions: readonly string[]): boolean {
    if (!this.branchId()) return false;
    if (!this.otherBranchId()) return this.auth.hasPermissionAny(permissions);
    const held = this.there.value()?.given;
    return !!held && permissions.some((p) => held.has(p));
  }

  reload(): void {
    this.there.reload();
  }
}
