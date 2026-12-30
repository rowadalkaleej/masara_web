import { CARE_TEAM_ROLES, NavItem } from '@core';
import { IP } from './data-access/permissions';

/** The pages of the module that belong to nobody's student file: the caller's day and their own sessions, and the week of a branch. */
export const IEP_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.today',
    route: '/iep/today',
    group: 'specialEducation',
    portal: 'staff',
    icon: 'today',
    roles: CARE_TEAM_ROLES,
  },
  {
    labelKey: 'nav.sessionsWithStudents',
    route: '/iep/sessions',
    group: 'specialEducation',
    also: ['/iep'],
    portal: 'staff',
    icon: 'event_note',
    roles: CARE_TEAM_ROLES,
  },
  {
    labelKey: 'nav.classSchedule',
    route: '/iep/class-schedule',
    group: 'specialEducation',
    also: ['/iep'],
    portal: 'staff',
    icon: 'calendar_view_week',
    permissions: [IP.classSchedulesManage],
  },
];
