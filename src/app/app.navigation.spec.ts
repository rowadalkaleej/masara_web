import { NAV_ITEMS, NavItem, Portal, isNavVisible } from '@core';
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
