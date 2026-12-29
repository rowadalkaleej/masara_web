import { NavItem } from '@core';

/** Menu entries this module contributes to the shell. Kept separate from routes so it can load eagerly. */
export const EDUCATION_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.education',
    route: '/education',
    group: 'learning',
    portal: 'staff',
    icon: 'school',
    permissions: ['education.structure.view'],
  },
];
