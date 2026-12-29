import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService, NAV_ITEMS, NavItem, Portal, isNavVisible } from '@core';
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
