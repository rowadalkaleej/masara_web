/**
 * Public API of the Diagnosis module. Other modules may import only from '@modules/diagnosis', never from its
 * internal folders. The "Refer" button, the link to the diagnosis page and the mark "Medical report missing" reach the
 * student file through tokens in '@core', and so do the cards for a guardian on a child's page. The IEP has the same
 * readers as the diagnosis, shows and changes the care team with the card of this module, and offers a re-diagnosis once it
 * was completed. Identity asks for the reason of a declined appointment with the dialog of this module.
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
/** The dialog that asks for the reason of an action, and what opens it. It shows the texts of this module. */
export const loadReasonDialog = () => import('./ui/reason-dialog');
/** The service that opens the dialog to start a re-diagnosis. It shows the texts of this module. */
export const loadReDiagnosisStarter = () =>
  import('./feature-student-diagnosis/re-diagnosis-starter').then((c) => c.ReDiagnosisStarter);
