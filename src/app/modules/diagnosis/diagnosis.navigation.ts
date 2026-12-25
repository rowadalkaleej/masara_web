import { NavItem } from '@core';
import { DP } from './data-access/permissions';

/** The Diagnosis menu entry: for people who send referrals, and for the Supervisors who decide them. */
export const DIAGNOSIS_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.diagnosis',
    route: '/diagnosis',
    portal: 'staff',
    icon: 'stethoscope',
    anyOf: [DP.referralsSend],
    supervisors: true,
  },
];
