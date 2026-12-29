import { MyChildCard, StudentLink } from '@core';
import { readsDiagnosis } from '@modules/diagnosis';

/** The student's IEPs, from the student file. The API lets the readers of the diagnosis read them, and nobody else. */
export const IEP_STUDENT_LINKS: StudentLink[] = [
  {
    key: 'iep',
    labelKey: 'studentLinks.iep',
    icon: 'assignment',
    route: (studentId) => `/iep/students/${studentId}`,
    visible: readsDiagnosis,
  },
];

/** On a child's page, for their guardian: the way to the page of the IEP, and the progress reports. */
export const IEP_MY_CHILD_CARDS: MyChildCard[] = [
  {
    scope: 'iep',
    load: () => import('./feature-my-iep/my-iep-link-card').then((c) => c.MyIepLinkCard),
  },
  { scope: 'iep', load: () => import('./feature-my-iep/my-reports').then((c) => c.MyReports) },
];
