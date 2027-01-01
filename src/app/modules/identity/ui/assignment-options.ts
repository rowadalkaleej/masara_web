import { Injectable, computed, inject } from '@angular/core';
import { AuthService, BranchContextService, LanguageService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { Loaded, localName, translationChanges, named } from '@shared';
import { map } from 'rxjs';
import { IdentityApi } from '../data-access/identity.api';
import { AssignmentItem, RoleListItem } from '../data-access/models';
import { P } from '../data-access/permissions';

/** System key of the branch Supervisor role, given and removed only with `identity.supervisors.appoint`. */
export const SUPERVISOR_ROLE_KEY = 'branch_special_education_supervisor';

/** System key of the Head Supervisor role, which is for every branch. */
export const HEAD_SUPERVISOR_ROLE_KEY = 'special_education_supervisor';

/** The API lets nobody else give a role that is for every branch: a permission held in one branch is not enough. */
const ADMINISTRATOR_ROLE_KEYS = ['platform_admin', 'company_admin'];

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

/**
 * Of these, the ones to offer to someone who works in a branch: those given in a branch, and to an administrator the
 * Head Supervisor role too. They always work in some branch, so there is no other place to appoint one.
 */
export function offeredInBranch(
  roles: readonly RoleListItem[],
  isAdministrator: boolean,
): RoleListItem[] {
  return roles.filter(
    (r) => r.level === 'branch' || (isAdministrator && r.systemKey === HEAD_SUPERVISOR_ROLE_KEY),
  );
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
 * branch roles, starting with that branch, and an administrator the Head Supervisor role; the server still checks every assignment (BR-014).
 */
@Injectable()
export class AssignmentOptions {
  private readonly api = inject(IdentityApi);
  private readonly context = inject(BranchContextService);
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);

  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  private readonly allRoles = new Loaded(() =>
    this.api.roles({ page: 1, pageSize: 100, status: 'active' }).pipe(map((page) => page.items)),
  );
  readonly branches = new Loaded(() =>
    this.api.branches().pipe(map((branches) => branches.filter((b) => b.isActive))),
  );
  readonly defaultBranchId = computed(
    () => this.context.activeBranchId() ?? this.branches.value()?.[0]?.id ?? null,
  );
  readonly roles = this.allRoles.map((all) => {
    const roles = offeredRoles(all, (p) => this.auth.hasPermission(p));
    return this.context.activeBranchId()
      ? offeredInBranch(roles, this.context.holdsRole(ADMINISTRATOR_ROLE_KEYS))
      : roles;
  });
  readonly roleText = (role: RoleListItem) => {
    this.translations();
    const name = localName(this.language.code(), role.nameAr, role.nameEn);
    return `${named(name)} · ${this.transloco.translate(`level.${role.level}`)}`;
  };

  load(): void {
    this.allRoles.reload();
    this.branches.reload();
  }

  role(id: string | null): RoleListItem | undefined {
    return this.allRoles.value()?.find((r) => r.id === id);
  }
}
