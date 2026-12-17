import { NavItem } from '@core';
import { READERS } from './data-access/permissions';

/** Menu entry of the Diagnosis module (Diagnosis v2 step 1, frontend.md §2). */
export const DIAGNOSIS_NAV_ITEMS: NavItem[] = [
  { labelKey: 'nav.diagnosis', route: '/diagnosis', icon: 'stethoscope', anyOf: READERS },
];
