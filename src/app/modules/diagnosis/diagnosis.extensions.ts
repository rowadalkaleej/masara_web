import { StudentAction } from '@core';
import { DP } from './data-access/permissions';

/** "Refer" on the student file. Only an applicant or an enrolled (Active) student can be referred. */
export const DIAGNOSIS_STUDENT_ACTIONS: StudentAction[] = [
  {
    key: 'refer',
    labelKey: 'studentActions.refer',
    icon: 'assignment_add',
    anyOf: [DP.referralsSend],
    statuses: ['Applicant', 'Active'],
    scope: 'diagnosis',
    load: () => import('./feature-referrals/refer-dialog').then((c) => c.ReferDialog),
  },
];
