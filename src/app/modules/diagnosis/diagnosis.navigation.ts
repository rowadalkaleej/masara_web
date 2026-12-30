import { CARE_TEAM_ROLES, NavItem } from '@core';
import { DP } from './data-access/permissions';

/** The Diagnosis menu entry: for who sends referrals or can be on a care team, and for the Supervisors. */
export const DIAGNOSIS_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.diagnosis',
    route: '/diagnosis',
    group: 'specialEducation',
    portal: 'staff',
    icon: 'stethoscope',
    anyOf: [DP.referralsSend],
    supervisors: true,
    roles: CARE_TEAM_ROLES,
  },
];
