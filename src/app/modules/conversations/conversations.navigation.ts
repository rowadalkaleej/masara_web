import { Signal, computed, inject } from '@angular/core';
import { AuthService, BranchContextService, NavItem } from '@core';
import { AddedScope } from './data-access/added-scope';
import { CP } from './data-access/permissions';
import { SupervisorScope } from './data-access/supervisor-scope';

/** Those who read the inbox without being Supervisors: the Organization Administrator every branch's, the Branch Manager
 * and the Academic Coordinator their own branch's. The Platform Administrator does not. */
const INBOX_READER_ROLE_KEYS = ['company_admin', 'branch_manager', 'academic_coordinator'];

/** Administrators hold every permission, so the role decides. */
function holdsInActiveBranch(...roleKeys: string[]): Signal<boolean> {
  const context = inject(BranchContextService);
  return computed(
    () =>
      !!context.activeBranch()?.roles.some((r) => !!r.systemKey && roleKeys.includes(r.systemKey)),
  );
}

function readsBranchInbox(): Signal<boolean> {
  const supervises = inject(SupervisorScope).supervisesActiveBranch;
  const reads = holdsInActiveBranch(...INBOX_READER_ROLE_KEYS);
  return computed(() => reads() || supervises());
}

/** Menu entries this module contributes to the shell: one for guardians, one for Supervisors and the others who
 * read the branch inbox, and one for the care team members who were added to a conversation. */
export const CONVERSATIONS_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.myConversations',
    route: '/conversations',
    portal: 'guardian',
    icon: 'forum',
    permissions: [CP.myChildrenView],
    // Not by the active branch: a guardian may have none.
    visible: () => inject(AuthService).isGuardian,
  },
  {
    labelKey: 'nav.branchInbox',
    route: '/conversations/inbox',
    group: 'specialEducation',
    also: ['/conversations'],
    portal: 'staff',
    icon: 'inbox',
    permissions: [CP.studentsView],
    visible: readsBranchInbox,
  },
  {
    labelKey: 'nav.addedConversations',
    route: '/conversations/added',
    group: 'specialEducation',
    also: ['/conversations'],
    portal: 'staff',
    icon: 'forum',
    visible: () => inject(AddedScope).isInAny,
  },
];
