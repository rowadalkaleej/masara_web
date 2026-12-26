import { StudentLink } from '@core';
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
