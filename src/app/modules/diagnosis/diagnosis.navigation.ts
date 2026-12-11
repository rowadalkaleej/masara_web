import { NavItem } from '@core';
import { CATALOGUE_READERS, DP, TASK_HOLDERS } from './data-access/permissions';

/** Menu entries of the Diagnosis module (diagnosis plan W8): the module, and a teacher's evaluation tasks. */
export const DIAGNOSIS_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.diagnosis',
    route: '/diagnosis',
    icon: 'stethoscope',
    anyOf: [...CATALOGUE_READERS, DP.recordsView, DP.evaluationsApprove],
  },
  {
    labelKey: 'nav.evaluationTasks',
    route: '/diagnosis/tasks',
    icon: 'assignment',
    anyOf: TASK_HOLDERS,
  },
];
