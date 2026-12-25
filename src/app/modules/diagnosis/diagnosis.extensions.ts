import { inject } from '@angular/core';
import {
  BranchContextService,
  SpecialEducationScopeService,
  StudentAction,
  StudentLink,
  StudentMark,
} from '@core';
import { DiagnosisApi } from './data-access/diagnosis.api';
import { DP } from './data-access/permissions';

/** "Refer" on the student file. Only an applicant or an enrolled (Active) student can be referred. */
export const DIAGNOSIS_STUDENT_ACTIONS: StudentAction[] = [
  {
    key: 'refer',
    labelKey: 'studentActions.refer',
    icon: 'assignment_add',
    anyOf: [DP.referralsSend],
    statuses: ['Applicant', 'Active'],
    load: () => import('./feature-referrals/refer-dialog').then((c) => c.ReferDialog),
  },
];

const ORGANIZATION_ADMINISTRATOR = 'company_admin';
/** Those who read the diagnoses of their own branch without being Supervisors. */
const BRANCH_READERS = ['branch_manager', 'academic_coordinator'];

/**
 * Who reads the diagnosis of a student of `branchId`, as the API decides it: the Supervisors of the branch, the Head
 * Supervisor, the Organization Administrator, and the branch's readers. Administrators hold every permission and the
 * Platform Administrator reads no diagnosis, so the role decides.
 */
function readsDiagnoses(): (branchId: string) => boolean {
  const branches = inject(BranchContextService).branches;
  const { scope } = inject(SpecialEducationScopeService);
  return (branchId) => {
    const { isHeadSupervisor, supervisorBranches } = scope();
    return (
      isHeadSupervisor ||
      supervisorBranches.some((b) => b.id === branchId) ||
      branches().some((b) =>
        b.roles.some(
          ({ systemKey }) =>
            systemKey === ORGANIZATION_ADMINISTRATOR ||
            (b.id === branchId && !!systemKey && BRANCH_READERS.includes(systemKey)),
        ),
      )
    );
  };
}

/** The student's diagnosis page, from the student file. */
export const DIAGNOSIS_STUDENT_LINKS: StudentLink[] = [
  {
    key: 'diagnosis',
    labelKey: 'studentLinks.diagnosis',
    icon: 'stethoscope',
    route: (studentId) => `/diagnosis/students/${studentId}`,
    visible: readsDiagnoses,
  },
];

/** "Medical report missing", beside the student's status. It blocks nothing. */
export const DIAGNOSIS_STUDENT_MARKS: StudentMark[] = [
  {
    key: 'medical-report-missing',
    labelKey: 'studentMarks.medicalReportMissing',
    visible: readsDiagnoses,
    carriedBy: () => {
      const api = inject(DiagnosisApi);
      return (studentId) => api.medicalReportMissing(studentId);
    },
  },
];
