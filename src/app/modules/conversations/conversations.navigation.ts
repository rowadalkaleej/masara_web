import { Signal, computed, inject } from '@angular/core';
import { BranchContextService, NavItem } from '@core';
import { CP } from './data-access/permissions';
import { SupervisorScope } from './data-access/supervisor-scope';

/** The system role every guardian with an account holds. */
const PARENT_ROLE_KEY = 'parent';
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
    visible: () => holdsInActiveBranch(PARENT_ROLE_KEY),
  },
  {
    labelKey: 'nav.branchInbox',
    route: '/conversations/inbox',
    icon: 'inbox',
    permissions: [CP.studentsView],
    visible: readsBranchInbox,
  },
];
