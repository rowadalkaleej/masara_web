import { Portal } from '@core';
import { HP } from '../data-access/permissions';
import { homeLayout } from './home-page';

const userIn = (portal: Portal | null, ...held: string[]) => ({
  portal: () => portal,
  hasPermission: (p: string) => held.includes(p),
});
/** As with an older API, which does not say the portal. */
const user = (...held: string[]) => userIn(null, ...held);

describe('home layout by role', () => {
  it('gives a parent the parent page', () => {
    expect(homeLayout(user(HP.myChildren))).toBe('parent');
  });

  it('gives approvers the dashboard', () => {
    expect(homeLayout(user(HP.branchesView, HP.resultsApprove))).toBe('dashboard');
  });

  it('gives everyone else the work queue', () => {
    expect(homeLayout(user())).toBe('queue');
    expect(homeLayout(user(HP.myChildren, HP.branchesView))).toBe('queue');
  });

  it('gives the parent page in the Guardian portal, whatever the permissions', () => {
    expect(homeLayout(userIn('guardian'))).toBe('parent');
    expect(homeLayout(userIn('guardian', HP.branchesView, HP.resultsApprove))).toBe('parent');
  });

  it('never gives the parent page in the Staff portal', () => {
    expect(homeLayout(userIn('staff', HP.myChildren))).toBe('queue');
    expect(homeLayout(userIn('staff', HP.myChildren, HP.resultsApprove))).toBe('dashboard');
  });
});
