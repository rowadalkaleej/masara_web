import { NavItem } from '@core';
import { P } from './data-access/permissions';

/** Menu entries this module contributes to the shell. Kept separate from routes so it can load eagerly. */
export const IDENTITY_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.users',
    route: '/identity/users',
    group: 'organization',
    portal: 'staff',
    icon: 'group',
    anyOf: [P.usersView, P.supervisorsAppoint],
  },
  {
    labelKey: 'nav.roles',
    route: '/identity/roles',
    group: 'organization',
    portal: 'staff',
    icon: 'admin_panel_settings',
    permissions: [P.rolesView],
  },
  {
    labelKey: 'nav.securityActivity',
    route: '/identity/security-activity',
    group: 'organization',
    portal: 'staff',
    icon: 'shield_person',
    permissions: [P.securityEventsView],
  },
];
