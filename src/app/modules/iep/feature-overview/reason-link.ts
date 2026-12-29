import { objectiveFragment } from '@core';
import { OverviewReason, ReasonKind } from '../data-access/overview-models';

export interface ReasonLink {
  link: unknown[];
  fragment?: string;
  queryParams?: Record<string, string>;
}

const objective = ({ iepId, subjectId }: OverviewReason): ReasonLink => ({
  link: ['/iep/ieps', iepId],
  fragment: objectiveFragment(subjectId!),
});
const iep = ({ iepId }: OverviewReason): ReasonLink => ({ link: ['/iep/ieps', iepId] });
const session = ({ subjectId }: OverviewReason): ReasonLink => ({
  link: ['/iep/sessions', subjectId],
});
const diagnosisPage = (_: OverviewReason, studentId: string): ReasonLink => ({
  link: ['/diagnosis/students', studentId],
});

/** Where each reason is decided, at the thing itself where the page can. A met mastery rule is confirmed on the overview. */
const LINKS: Record<
  Exclude<ReasonKind, 'RuleMet'>,
  (reason: OverviewReason, studentId: string, branchId: string) => ReasonLink
> = {
  Referral: (r) => ({ link: ['/diagnosis/referrals', r.subjectId] }),
  GuardianUpload: diagnosisPage,
  DiagnosisToApprove: (r) => ({
    link: ['/diagnosis/educational-diagnoses', r.subjectId, 'review'],
  }),
  DraftIep: iep,
  PendingObjective: objective,
  Suggestion: iep,
  ToReassign: iep,
  SessionChange: session,
  // That page is of the active branch.
  NeedsRescheduling: ({ subjectId }, _studentId, inBranch) => ({
    link: ['/iep/class-schedule'],
    queryParams: { inBranch, reschedule: subjectId! },
  }),
  ReportToPublish: (r) => ({ link: ['/iep/reports', r.subjectId] }),
  OverdueConversation: (r) => ({ link: ['/conversations', r.subjectId] }),
  NoImprovement: objective,
  NoSession: objective,
  CheckDue: objective,
  SessionLeftOpen: session,
  IepEnding: iep,
  ReDiagnosisDue: diagnosisPage,
  ReviewDate: (r) => ({ link: ['/diagnosis/educational-diagnoses', r.subjectId] }),
};

/** Null for whoever only reads, and for what is decided in place. */
export function reasonLink(
  reason: OverviewReason,
  studentId: string,
  branchId: string,
): ReasonLink | null {
  if (!reason.subjectId || reason.kind === 'RuleMet') return null;
  return LINKS[reason.kind](reason, studentId, branchId);
}
