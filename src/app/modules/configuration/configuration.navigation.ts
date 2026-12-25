import { NavItem } from '@core';

/** Menu entries this module contributes to the shell. Kept separate from routes so it can load eagerly. */
export const CONFIGURATION_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.configuration',
    route: '/configuration',
    portal: 'staff',
    icon: 'settings',
    permissions: ['configuration.settings.view'],
  },
];
