import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService, BranchContextService } from '@core';
import { IdentityApi } from '../data-access/identity.api';
import { AssignmentItem, BranchOption, RoleListItem } from '../data-access/models';
import { P } from '../data-access/permissions';

/** System key of the branch Supervisor role, given and removed only with `identity.supervisors.appoint`. */
export const SUPERVISOR_ROLE_KEY = 'branch_special_education_supervisor';

type Holds = (permission: string) => boolean;

/**
 * The roles to offer: the Supervisor role only to those who may appoint Supervisors, and nothing else to
 * those who may only do that.
 */
export function offeredRoles(roles: readonly RoleListItem[], holds: Holds): RoleListItem[] {
  const appoints = holds(P.supervisorsAppoint);
  const supervisorsOnly = appoints && !holds(P.accessAssign);
  return roles.filter((r) => (r.systemKey === SUPERVISOR_ROLE_KEY ? appoints : !supervisorsOnly));
}

/** Whether to offer removing this assignment. */
export function canRemoveAssignment(
  item: Pick<AssignmentItem, 'roleSystemKey'>,
  holds: Holds,
): boolean {
  return holds(item.roleSystemKey === SUPERVISOR_ROLE_KEY ? P.supervisorsAppoint : P.accessAssign);
}

/**
 * The roles and branches a user is offered when assigning access. Someone working in a branch is offered
 * branch roles only, starting with that branch; the server still checks every assignment (BR-014).
 */
@Injectable()
export class AssignmentOptions {
  private readonly api = inject(IdentityApi);
  private readonly context = inject(BranchContextService);
  private readonly auth = inject(AuthService);

  private readonly allRoles = signal<RoleListItem[]>([]);
  readonly branches = signal<BranchOption[]>([]);
  readonly defaultBranchId = computed(
    () => this.context.activeBranchId() ?? this.branches()[0]?.id ?? null,
  );
  readonly roles = computed(() => {
    const roles = offeredRoles(this.allRoles(), (p) => this.auth.hasPermission(p));
    return this.context.activeBranchId() ? roles.filter((r) => r.level === 'branch') : roles;
  });

  load(): void {
    this.api.roles({ page: 1, pageSize: 100, status: 'active' }).subscribe({
      next: (page) => this.allRoles.set(page.items),
      error: () => this.allRoles.set([]),
    });
    this.api.branches().subscribe({
      next: (branches) => this.branches.set(branches.filter((b) => b.isActive)),
      error: () => this.branches.set([]),
    });
  }

  role(id: string | null): RoleListItem | undefined {
    return this.allRoles().find((r) => r.id === id);
  }
}
