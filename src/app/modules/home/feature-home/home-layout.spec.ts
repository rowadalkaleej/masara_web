import { HP } from '../data-access/permissions';
import { homeLayout } from './home-page';

const user = (...held: string[]) => ({
  hasPermission: (p: string) => held.includes(p),
  hasPermissionAny: (ps: readonly string[]) => ps.some((p) => held.includes(p)),
});

describe('home layout by role', () => {
  it('gives a parent the parent page', () => {
    expect(homeLayout(user(HP.myChildren))).toBe('parent');
  });

  it('gives approvers the dashboard', () => {
    expect(homeLayout(user(HP.branchesView, HP.resultsApprove))).toBe('dashboard');
    expect(homeLayout(user(HP.evaluationsApprove))).toBe('dashboard');
  });

  it('gives everyone else the work queue', () => {
    expect(homeLayout(user())).toBe('queue');
    expect(homeLayout(user(HP.myChildren, HP.branchesView))).toBe('queue');
  });
});
