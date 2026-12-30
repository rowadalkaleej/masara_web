import { NavItem } from '@core';

/** Menu entries this module contributes to the shell. Kept separate from routes so it can load eagerly. */
export const CATALOG_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.catalog',
    route: '/catalog',
    group: 'specialEducation',
    portal: 'staff',
    icon: 'library_books',
    permissions: ['catalog.view'],
  },
];
