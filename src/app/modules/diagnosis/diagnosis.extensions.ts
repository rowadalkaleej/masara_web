import { Signal, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  BranchContextService,
  CARE_TEAM_ROLES,
  MyChildCard,
  SpecialEducationScopeService,
  StudentAction,
  StudentLink,
  StudentMark,
} from '@core';
import { map, of, switchMap } from 'rxjs';
import { DiagnosisApi } from './data-access/diagnosis.api';
import { DiagnosisReadersStore } from './data-access/diagnosis-readers.store';
import { DP } from './data-access/permissions';

/** "Refer" on the student file. Only an applicant or an enrolled student can be referred, also one who is suspended. */
export const DIAGNOSIS_STUDENT_ACTIONS: StudentAction[] = [
  {
    key: 'refer',
    labelKey: 'studentActions.refer',
    icon: 'assignment_add',
    anyOf: [DP.referralsSend],
    statuses: ['Applicant', 'Active', 'Suspended'],
    scope: 'diagnosis',
    load: () => import('./feature-referrals/refer-dialog').then((c) => c.ReferDialog),
  },
];

const ORGANIZATION_ADMINISTRATOR = 'company_admin';
/** Those who read the diagnoses of their own branch without being Supervisors. */
const BRANCH_READERS = ['branch_manager', 'academic_coordinator'];

/**
 * Who reads the diagnosis of every student of `branchId`, as the API decides it: the Supervisors of the branch, the Head
 * Supervisor, the Organization Administrator, and the branch's readers. Administrators hold every permission and the
 * Platform Administrator reads no diagnosis, so the role decides.
 */
function readsDiagnosesOfBranch(): (branchId: string) => boolean {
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

/**
 * Who reads the diagnosis of this student: the readers of the branch, and the student's care team. No role says who is on
 * a care team, so for a teacher or specialist the API is asked.
 */
export function readsDiagnosis(
  student: Signal<{ id: string; branchId: string } | null>,
): Signal<boolean> {
  const ofBranch = readsDiagnosesOfBranch();
  const branches = inject(BranchContextService);
  const readers = inject(DiagnosisReadersStore);
  const byRole = computed(() => {
    const s = student();
    return !!s && ofBranch(s.branchId);
  });
  const toAsk = computed(() =>
    !byRole() && branches.holdsRole(CARE_TEAM_ROLES) ? (student()?.id ?? null) : null,
  );
  /** The last student whose diagnosis the API lets them read. */
  const readable = toSignal(
    toObservable(toAsk).pipe(
      switchMap((id) =>
        id ? readers.readsDiagnosisOf(id).pipe(map((reads) => (reads ? id : null))) : of(null),
      ),
    ),
    { initialValue: null },
  );
  return computed(() => byRole() || (!!readable() && readable() === student()?.id));
}

/** The student's diagnosis page, from the student file. */
export const DIAGNOSIS_STUDENT_LINKS: StudentLink[] = [
  {
    key: 'diagnosis',
    labelKey: 'studentLinks.diagnosis',
    icon: 'stethoscope',
    route: (studentId) => `/diagnosis/students/${studentId}`,
    visible: readsDiagnosis,
  },
];

/** "Medical report missing", beside the student's status. It blocks nothing. */
export const DIAGNOSIS_STUDENT_MARKS: StudentMark[] = [
  {
    key: 'medical-report-missing',
    labelKey: 'studentMarks.medicalReportMissing',
    visible: readsDiagnosis,
    carriedBy: () => {
      const api = inject(DiagnosisApi);
      return (studentId) => api.medicalReportMissing(studentId);
    },
  },
];

/**
 * On a child's page, for their guardian: the questions of the school when there are any, the way to the diagnosis page,
 * and the medical reports they send.
 */
export const DIAGNOSIS_MY_CHILD_CARDS: MyChildCard[] = [
  {
    load: () => import('./feature-my-questions/my-questions-card').then((c) => c.MyQuestionsCard),
  },
  {
    load: () =>
      import('./feature-my-diagnosis/my-diagnosis-link-card').then((c) => c.MyDiagnosisLinkCard),
  },
  {
    load: () => import('./feature-my-uploads/my-uploads-card').then((c) => c.MyUploadsCard),
  },
];
