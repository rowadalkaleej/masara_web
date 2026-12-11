import { AuthService } from '@core';
import { HP } from './permissions';

/** Which home a user gets (role dashboards, lotfi's pick): D1 for those who approve (managers, coordinators,
 * supervisors), the D3 work queue for everyone else, and the queue's parent version for parents. */
export type HomeLayout = 'dashboard' | 'queue' | 'parent';

export function homeLayout(
  auth: Pick<AuthService, 'hasPermission' | 'hasPermissionAny'>,
): HomeLayout {
  if (auth.hasPermission(HP.myChildren) && !auth.hasPermission(HP.branchesView)) {
    return 'parent';
  }
  return auth.hasPermissionAny([HP.resultsApprove, HP.evaluationsApprove]) ? 'dashboard' : 'queue';
}
