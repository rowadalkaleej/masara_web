import { NavItem } from '@core';

/** Menu entries this module contributes to the shell. Kept separate from routes so it can load eagerly. */
export const IDENTITY_NAV_ITEMS: NavItem[] = [
  { labelKey: 'nav.identity', route: '/identity', icon: 'manage_accounts' },
];
