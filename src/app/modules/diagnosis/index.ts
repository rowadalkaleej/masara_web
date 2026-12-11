/**
 * Public API of the Diagnosis module. Other modules may import only from '@modules/diagnosis', never from its
 * internal folders. The student file tab and the parent card reach Students through tokens in '@core'.
 */
export { DIAGNOSIS_NAV_ITEMS } from './diagnosis.navigation';
export { DIAGNOSIS_CHILD_CARDS, DIAGNOSIS_STUDENT_TABS } from './diagnosis.extensions';
