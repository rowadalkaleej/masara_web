/**
 * Public API of the Diagnosis module. Other modules may import only from '@modules/diagnosis', never from its
 * internal folders. The "Refer" button and the link to the diagnosis page reach the student file through tokens in
 * '@core'.
 */
export { DIAGNOSIS_STUDENT_ACTIONS, DIAGNOSIS_STUDENT_LINKS } from './diagnosis.extensions';
