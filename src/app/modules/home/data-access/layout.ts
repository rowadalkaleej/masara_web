import { AuthService, Portal } from '@core';
import { HP } from './permissions';

/** Which home a user gets (role dashboards, lotfi's pick): D1 for those who approve (managers, coordinators),
 * the D3 work queue for everyone else, and the queue's parent version in the Guardian portal. */
export type HomeLayout = 'dashboard' | 'queue' | 'parent';

export function homeLayout(
  auth: Pick<AuthService, 'hasPermission'> & { portal: () => Portal | null },
): HomeLayout {
  const portal = auth.portal();
  // An older API does not say the portal: the permissions decide then.
  const isParent = portal
    ? portal === 'guardian'
    : auth.hasPermission(HP.myChildren) && !auth.hasPermission(HP.branchesView);
  if (isParent) {
    return 'parent';
  }
  return auth.hasPermission(HP.resultsApprove) ? 'dashboard' : 'queue';
}
