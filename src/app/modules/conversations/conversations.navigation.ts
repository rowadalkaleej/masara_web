import { Signal, computed, inject } from '@angular/core';
import { AuthService, BranchContextService, NavItem } from '@core';
import { CP } from './data-access/permissions';
import { SupervisorScope } from './data-access/supervisor-scope';

/** The Organization Administrator, who reads every branch's inbox. The Platform Administrator does not. */
const ORGANIZATION_ADMINISTRATOR_ROLE_KEY = 'company_admin';

/** Administrators hold every permission, so the role decides. */
function holdsInActiveBranch(roleKey: string): Signal<boolean> {
  const context = inject(BranchContextService);
  return computed(() => !!context.activeBranch()?.roles.some((r) => r.systemKey === roleKey));
}

function readsBranchInbox(): Signal<boolean> {
  const supervises = inject(SupervisorScope).supervisesActiveBranch;
  const administers = holdsInActiveBranch(ORGANIZATION_ADMINISTRATOR_ROLE_KEY);
  return computed(() => administers() || supervises());
}

/** Menu entries this module contributes to the shell: one for guardians, one for Supervisors and the Organization
 * Administrator. */
export const CONVERSATIONS_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.myConversations',
    route: '/conversations',
    icon: 'forum',
    permissions: [CP.myChildrenView],
    // Not by the active branch: a guardian may have none.
    visible: () => inject(AuthService).isGuardian,
  },
  {
    labelKey: 'nav.branchInbox',
    route: '/conversations/inbox',
    icon: 'inbox',
    permissions: [CP.studentsView],
    visible: readsBranchInbox,
  },
];
