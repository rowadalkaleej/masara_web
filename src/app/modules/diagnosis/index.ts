/**
 * Public API of the Diagnosis module. Other modules may import only from '@modules/diagnosis', never from its
 * internal folders. The "Refer" button, the link to the diagnosis page and the mark "Medical report missing" reach the
 * student file through tokens in '@core', and so does the card for a guardian's medical reports on a child's page.
 */
export {
  DIAGNOSIS_MY_CHILD_CARDS,
  DIAGNOSIS_STUDENT_ACTIONS,
  DIAGNOSIS_STUDENT_LINKS,
  DIAGNOSIS_STUDENT_MARKS,
} from './diagnosis.extensions';
