import { Injectable, computed, inject, signal } from '@angular/core';
import { BranchContextService } from '@core';
import { IdentityApi } from '../data-access/identity.api';
import { BranchOption, RoleListItem } from '../data-access/models';

/**
 * The roles and branches an administrator is offered when assigning access. Someone working in a branch is
 * offered branch roles only, starting with that branch; the server still checks every assignment (BR-014).
 */
@Injectable()
export class AssignmentOptions {
  private readonly api = inject(IdentityApi);
  private readonly context = inject(BranchContextService);

  private readonly allRoles = signal<RoleListItem[]>([]);
  readonly branches = signal<BranchOption[]>([]);
  readonly defaultBranchId = computed(
    () => this.context.activeBranchId() ?? this.branches()[0]?.id ?? null,
  );
  readonly roles = computed(() =>
    this.context.activeBranchId()
      ? this.allRoles().filter((r) => r.level === 'branch')
      : this.allRoles(),
  );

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
