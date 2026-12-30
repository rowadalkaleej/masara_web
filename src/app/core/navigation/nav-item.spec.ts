import { NavViewer, activeNavItem, isNavVisible } from './nav-item';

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

  it('shows an `organizationWide` entry only to who holds it in the whole organization', () => {
    const history = { organizationWide: ['audit'] };
    const everywhere = (...held: string[]) => ({
      ...viewer(['audit']),
      holdsOrganizationWide: (p: readonly string[]) => p.every((code) => held.includes(code)),
    });
    expect(isNavVisible(history, everywhere('audit'))).toBe(true);
    expect(isNavVisible(history, everywhere('catalog'))).toBe(false);
    expect(isNavVisible(history, viewer(['audit']))).toBe(false);
    expect(isNavVisible({ ...history, supervisors: true }, viewer(['audit']))).toBe(false);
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

describe('activeNavItem', () => {
  const students = { route: '/students', also: ['/iep/ieps', '/iep/students'] };
  const scores = { route: '/students/scores', also: ['/students/results'] };
  const sessions = { route: '/iep/sessions', also: ['/iep'] };
  const items = [students, scores, sessions];

  it.each([
    ['/students', students],
    ['/students/42?tab=family#top', students],
    ['/students/scores', scores],
    ['/students/results', scores],
    ['/iep/ieps/7/set-up', students],
    ['/iep/sessions/3', sessions],
    ['/iep/my-week?week=2026-12-27', sessions],
  ])('gives %s one entry, the closest', (url, item) => {
    expect(activeNavItem(items, url)).toBe(item);
  });

  it('compares whole parts of an address, and gives none where nothing fits', () => {
    expect(activeNavItem(items, '/students-archive')).toBeNull();
    expect(activeNavItem(items, '/me/profile')).toBeNull();
  });

  it('takes the first entry when two cover the page equally', () => {
    const inbox = { route: '/conversations/inbox', also: ['/conversations'] };
    const added = { route: '/conversations/added', also: ['/conversations'] };
    expect(activeNavItem([inbox, added], '/conversations/5')).toBe(inbox);
    expect(activeNavItem([inbox, added], '/conversations/added')).toBe(added);
  });

  it('prefers its own address over an equally long other one', () => {
    const other = { route: '/a', also: ['/b/c'] };
    const own = { route: '/b/c' };
    expect(activeNavItem([other, own], '/b/c')).toBe(own);
  });
});
