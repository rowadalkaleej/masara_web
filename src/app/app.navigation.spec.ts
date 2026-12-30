import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService, NAV_ITEMS, NavItem, Portal, activeNavItem, isNavVisible } from '@core';
import { appConfig } from './app.config';

/** Every main menu entry, as the app registers them. */
const items = appConfig.providers
  .filter((p): p is typeof p & { useValue: NavItem[] } => 'provide' in p && p.provide === NAV_ITEMS)
  .flatMap((p) => p.useValue);

describe('main menu portals', () => {
  /** Holds every permission and role, and supervises: only the portal can hide an entry. */
  const shownIn = (portal: Portal | null) =>
    items
      .filter((item) =>
        isNavVisible(item, {
          hasPermission: () => true,
          hasPermissionAny: () => true,
          isSupervisor: () => true,
          hasRole: () => true,
          portal: () => portal,
        }),
      )
      .map((item) => item.route);
  const guardian = ['/my-children', '/my-children/contact', '/conversations'];

  it('are decided for every entry but Home', () => {
    expect(items.length).toBeGreaterThan(10);
    expect(items.filter((item) => !item.portal).map((item) => item.route)).toEqual(['/home']);
  });

  it('leave the Guardian portal its own entries only, whatever else the person may do', () => {
    expect(shownIn('guardian')).toEqual(['/home', ...guardian]);
  });

  it('leave the Staff portal everything else', () => {
    const all = items.map((item) => item.route);
    expect(shownIn('staff')).toEqual(all.filter((route) => !guardian.includes(route)));
    expect(shownIn(null)).toEqual(all);
  });
});

describe('main menu groups', () => {
  const inGroup = (group?: string) =>
    items.filter((item) => item.group === group).map((item) => item.route);

  it('hold the entries of staff in the order of the menu; Home and those of guardians have none', () => {
    expect(inGroup()).toEqual(['/home', '/my-children', '/my-children/contact', '/conversations']);
    expect(inGroup('learning')).toEqual(['/students', '/students/scores', '/education']);
    expect(inGroup('specialEducation')).toEqual([
      '/diagnosis',
      '/iep/today',
      '/iep/sessions',
      '/iep/class-schedule',
      '/catalog',
      '/conversations/inbox',
      '/conversations/added',
    ]);
    expect(inGroup('organization')).toEqual([
      '/organization',
      '/identity/users',
      '/identity/roles',
      '/identity/security-activity',
    ]);
    expect(inGroup('system')).toEqual([
      '/notifications/templates',
      '/notifications/deliveries',
      '/configuration',
    ]);
  });
});

describe('main menu entries for guardians', () => {
  it('are shown to guardians only, not to everybody who holds the permission', () => {
    const isGuardian = signal(false);
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: { isGuardian } }],
    });
    const rules = TestBed.runInInjectionContext(() =>
      items
        .filter((item) => item.portal === 'guardian')
        .map((item) => ({ route: item.route, visible: item.visible?.() })),
    );
    const shown = () =>
      rules.filter(({ visible }) => !visible || visible()).map(({ route }) => route);
    expect(shown()).toEqual([]);
    isGuardian.set(true);
    expect(shown()).toEqual(['/my-children', '/my-children/contact', '/conversations']);
  });
});

describe('the active entry of the main menu', () => {
  const guardian = items.filter((item) => item.portal !== 'staff');
  const staff = items.filter((item) => item.portal !== 'guardian');
  const inbox = staff.filter((item) => item.route !== '/conversations/added');
  const added = staff.filter((item) => item.route !== '/conversations/inbox');
  /** A specialist without the permission to see students. */
  const sessions = staff.filter((item) => item.route !== '/students');

  it.each([
    ['/students', staff, '/students'],
    ['/students/5?tab=family', staff, '/students'],
    ['/students/scores', staff, '/students/scores'],
    ['/students/results', staff, '/students/scores'],
    ['/iep/ieps/7', staff, '/students'],
    ['/iep/ieps/7/set-up', staff, '/students'],
    ['/iep/students/5', staff, '/students'],
    ['/iep/reports/3', staff, '/students'],
    ['/iep/accommodations', staff, '/students'],
    ['/iep/ieps/7', sessions, '/iep/sessions'],
    ['/iep/sessions/9', staff, '/iep/sessions'],
    ['/iep/today', staff, '/iep/today'],
    ['/iep/class-schedule', staff, '/iep/class-schedule'],
    ['/iep/overview', staff, '/home'],
    ['/diagnosis/students/5', staff, '/diagnosis'],
    ['/diagnosis/educational-diagnoses/8/review', staff, '/diagnosis'],
    ['/conversations/4', inbox, '/conversations/inbox'],
    ['/conversations/new', inbox, '/conversations/inbox'],
    ['/conversations/4', added, '/conversations/added'],
    ['/conversations/4', guardian, '/conversations'],
    ['/my-children/5/iep', guardian, '/my-children'],
    ['/my-children/contact', guardian, '/my-children/contact'],
    ['/education/groups/2', staff, '/education'],
    ['/catalog/goals/2', staff, '/catalog'],
    ['/identity/users/2', staff, '/identity/users'],
  ])('is on %s the one of that page', (url, shown, route) => {
    expect(activeNavItem(shown, url)?.route).toBe(route);
  });

  it.each(['/me', '/me/sessions', '/notifications'])('is none on %s', (url) => {
    expect(activeNavItem(staff, url)).toBeNull();
  });
});
