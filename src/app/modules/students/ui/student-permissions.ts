import { Injectable, Signal, computed, inject, signal } from '@angular/core';
import { AuthService, BranchContextService } from '@core';
import { Loaded } from '@shared';

/**
 * What the user may do with the student of a file. The API goes by their roles in the branch of the student, which can be another one
 * than the active branch, as after following the link to a brother. The page of the student provides it and names the branch with
 * `follow`. Until the roles there are known, and when they could not be read, it allows nothing.
 */
@Injectable()
export class StudentPermissions {
  private readonly auth = inject(AuthService);
  private readonly branches = inject(BranchContextService);
  private readonly followed = signal<Signal<string | null>>(signal(null));

  /** The branch of the student when it is not the active one, whose permissions the app has already. */
  private readonly otherBranchId = computed(() => {
    const branchId = this.followed()();
    return branchId === this.branches.activeBranchId() ? null : branchId;
  });
  private readonly there = Loaded.following(() => {
    const branchId = this.otherBranchId();
    return branchId ? this.auth.permissionsIn(branchId) : null;
  });
  readonly failed = this.there.failed;

  /** The branch of the student, or null while there is none. */
  follow(branchId: Signal<string | null>): void {
    this.followed.set(branchId);
  }

  has(permission: string): boolean {
    return this.hasAny([permission]);
  }

  /** At least one of them. */
  hasAny(permissions: readonly string[]): boolean {
    if (!this.otherBranchId()) return this.auth.hasPermissionAny(permissions);
    const held = this.there.value();
    return !!held && permissions.some((p) => held.has(p));
  }

  reload(): void {
    this.there.reload();
  }
}
