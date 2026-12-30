import { NavItem } from '@core';

/** Menu entries this module contributes to the shell. Kept separate from routes so it can load eagerly. */
export const ORGANIZATION_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.organization',
    route: '/organization',
    group: 'organization',
    portal: 'staff',
    icon: 'apartment',
    permissions: ['organization.branches.view'],
  },
];
