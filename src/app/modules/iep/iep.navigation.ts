import { CARE_TEAM_ROLES, NavItem } from '@core';
import { IP } from './data-access/permissions';

/** The two pages of the module that belong to nobody's student file: the caller's own sessions, and the week of a branch. */
export const IEP_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.sessionsWithStudents',
    route: '/iep/sessions',
    portal: 'staff',
    icon: 'event_note',
    roles: CARE_TEAM_ROLES,
  },
  {
    labelKey: 'nav.classSchedule',
    route: '/iep/class-schedule',
    portal: 'staff',
    icon: 'calendar_view_week',
    permissions: [IP.classSchedulesManage],
  },
];
