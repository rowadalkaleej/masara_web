import { CARE_TEAM_ROLES, NavItem } from '@core';

/** The one page of the module that belongs to nobody's student file: the caller's own sessions, for who can be on a care team. */
export const IEP_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.sessionsWithStudents',
    route: '/iep/sessions',
    portal: 'staff',
    icon: 'event_note',
    roles: CARE_TEAM_ROLES,
  },
];
