import { Signal, computed, inject } from '@angular/core';
import { BranchContextService, NavItem } from '@core';
import { CP } from './data-access/permissions';
import { SupervisorScope } from './data-access/supervisor-scope';

/** The system role every guardian with an account holds. */
const PARENT_ROLE_KEY = 'parent';

/** Administrators hold the guardians' permission too, so the role decides. */
function isGuardian(): Signal<boolean> {
  const context = inject(BranchContextService);
  return computed(
    () => !!context.activeBranch()?.roles.some((r) => r.systemKey === PARENT_ROLE_KEY),
  );
}

/** Menu entries this module contributes to the shell: one for guardians, one for Supervisors. */
export const CONVERSATIONS_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.myConversations',
    route: '/conversations',
    icon: 'forum',
    permissions: [CP.myChildrenView],
    visible: isGuardian,
  },
  {
    labelKey: 'nav.branchInbox',
    route: '/conversations/inbox',
    icon: 'inbox',
    permissions: [CP.studentsView],
    visible: () => inject(SupervisorScope).supervisesActiveBranch,
  },
];
