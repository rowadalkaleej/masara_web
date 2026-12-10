import { MyChildCard, StudentFileTab } from '@core';
import { TAB_READERS } from './data-access/permissions';

/** The "Diagnosis and evaluation" tab of the student file (W3–W5), opened by `?tab=diagnosis` links. */
export const DIAGNOSIS_STUDENT_TABS: StudentFileTab[] = [
  {
    key: 'diagnosis',
    labelKey: 'nav.diagnosisTab',
    anyOf: TAB_READERS,
    load: () =>
      import('./feature-student-diagnoses/diagnosis-tab').then((c) => c.StudentDiagnosisTab),
  },
];

/** The parent's card on a child's page (W7): diagnoses, questionnaires, shared evaluations. */
export const DIAGNOSIS_CHILD_CARDS: MyChildCard[] = [
  { load: () => import('./feature-my-children/child-card').then((c) => c.ChildDiagnosisCard) },
];
