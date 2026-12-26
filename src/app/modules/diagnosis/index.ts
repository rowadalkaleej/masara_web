/**
 * Public API of the Diagnosis module. Other modules may import only from '@modules/diagnosis', never from its
 * internal folders. The "Refer" button, the link to the diagnosis page and the mark "Medical report missing" reach the
 * student file through tokens in '@core', and so do the cards for a guardian on a child's page. The IEP has the same
 * readers as the diagnosis, and shows and changes the care team with the card of this module.
 */
export {
  DIAGNOSIS_MY_CHILD_CARDS,
  DIAGNOSIS_STUDENT_ACTIONS,
  DIAGNOSIS_STUDENT_LINKS,
  DIAGNOSIS_STUDENT_MARKS,
  readsDiagnosis,
} from './diagnosis.extensions';

/** Loaded when it is shown: the app reads this file at its start. */
export const loadCareTeamCard = () =>
  import('./feature-care-team/care-team-card').then((c) => c.CareTeamCard);
