import { NavItem } from '@core';

/** The home page is the first menu item for everyone (role dashboards). */
export const HOME_NAV_ITEMS: NavItem[] = [
  { labelKey: 'nav.home', route: '/home', also: ['/iep/overview'], icon: 'dashboard' },
];
