import { NavViewer, isNavVisible } from './nav-item';

function viewer(permissions: string[], supervisor = false): NavViewer {
  const granted = new Set(permissions);
  return {
    hasPermission: (p) => p.every((code) => granted.has(code)),
    hasPermissionAny: (p) => p.some((code) => granted.has(code)),
    isSupervisor: () => supervisor,
  };
}

describe('isNavVisible', () => {
  it('shows an entry without conditions to everyone', () => {
    expect(isNavVisible({}, viewer([]))).toBe(true);
  });

  it('asks for all of `permissions` and one of `anyOf`', () => {
    const item = { permissions: ['a', 'b'], anyOf: ['c', 'd'] };
    expect(isNavVisible(item, viewer(['a', 'b', 'd']))).toBe(true);
    expect(isNavVisible(item, viewer(['a', 'b']))).toBe(false);
    expect(isNavVisible(item, viewer(['a', 'c'], true))).toBe(false);
  });

  it('shows a `supervisors` entry to Supervisors, and to others only by permission', () => {
    const shared = { anyOf: ['send'], supervisors: true };
    expect(isNavVisible(shared, viewer([], true))).toBe(true);
    expect(isNavVisible(shared, viewer(['send']))).toBe(true);
    expect(isNavVisible(shared, viewer([]))).toBe(false);

    expect(isNavVisible({ supervisors: true }, viewer(['send']))).toBe(false);
    expect(isNavVisible({ supervisors: true }, viewer([], true))).toBe(true);
  });

  it('shows a `roles` entry to who holds one of them, and to others only by permission', () => {
    const teacher = {
      ...viewer([]),
      hasRole: (keys: readonly string[]) => keys.includes('teacher'),
    };
    expect(isNavVisible({ roles: ['teacher', 'specialist'] }, teacher)).toBe(true);
    expect(isNavVisible({ roles: ['specialist'] }, teacher)).toBe(false);
    expect(isNavVisible({ roles: ['specialist'] }, viewer(['send'], true))).toBe(false);

    const shared = { anyOf: ['send'], supervisors: true, roles: ['teacher'] };
    expect(isNavVisible(shared, teacher)).toBe(true);
    expect(isNavVisible(shared, viewer([], true))).toBe(true);
    expect(isNavVisible(shared, viewer(['send']))).toBe(true);
    expect(isNavVisible(shared, viewer([]))).toBe(false);
  });

  it('hides an entry of the other portal, whatever else would show it', () => {
    const inGuardian = { ...viewer(['a'], true), portal: () => 'guardian' as const };
    expect(isNavVisible({ portal: 'staff' }, inGuardian)).toBe(false);
    expect(isNavVisible({ portal: 'staff', permissions: ['a'] }, inGuardian)).toBe(false);
    expect(isNavVisible({ portal: 'staff', supervisors: true }, inGuardian)).toBe(false);
    expect(isNavVisible({ portal: 'guardian', permissions: ['a'] }, inGuardian)).toBe(true);
    expect(isNavVisible({ portal: 'guardian', permissions: ['b'] }, inGuardian)).toBe(false);
    expect(isNavVisible({ permissions: ['a'] }, inGuardian)).toBe(true);
  });

  it('hides nothing by portal from someone who does not switch', () => {
    const item = { portal: 'guardian' as const, permissions: ['a'] };
    expect(isNavVisible(item, viewer(['a']))).toBe(true);
    expect(isNavVisible(item, { ...viewer(['a']), portal: () => null })).toBe(true);
  });
});
