import {
  HEAD_SUPERVISOR,
  ORGANIZATION_ADMINISTRATOR,
  WorkBranches,
  supervisedBranch,
} from './home.api';
import { HomeData } from './models';

/**
 * The branches the dashboard's numbers and lists come from (review 2026-12-11, finding 3). The home reads every
 * branch the user reaches, whatever branch is picked in the switcher, so the subtitle names the branch only when the
 * numbers are that one branch's.
 */
export function shownBranches(d: HomeData): Set<string> {
  return new Set([
    ...(d.students?.branches ?? []).map((b) => b.branchId),
    ...(d.education?.branches ?? []).map((b) => b.branchId),
  ]);
}

/** Whether the table of branches has the numbers of special education: for the Organization Administrator, also when they are the Head Supervisor. */
export function hasSpecialEducation(
  d: HomeData,
  context: Pick<WorkBranches, 'holdsRole'>,
): boolean {
  return (
    context.holdsRole(ORGANIZATION_ADMINISTRATOR) &&
    !!d.overview &&
    (d.students?.branches ?? []).length > 1 &&
    !!d.overviewBranches?.length
  );
}

/**
 * Counts for the menu, keyed by route: score entry, results, the diagnosis sections to fill, the sessions that wait, new reports, and the
 * conversations. For a Supervisor also the students who wait for a decision in the branch that the home page shows. A number
 * that could not be read is left out.
 */
export function badgeCounts(d: HomeData, context: WorkBranches): Record<string, number> {
  const sum = (values: (number | null | undefined)[]) =>
    values.reduce<number>((n, v) => n + (v ?? 0), 0);
  const shown = supervisedBranch(context);
  const home = context.holdsRole(HEAD_SUPERVISOR)
    ? undefined
    : d.overviewBranches?.find((b) => b.branchId === shown?.id);
  return {
    '/home': home?.waitingForDecision ?? 0,
    '/students/scores':
      (d.students?.teaching ?? []).filter((t) => t.entered < t.students).length +
      sum((d.students?.branches ?? []).map((b) => b.sheetsToApprove)),
    '/students/results': sum((d.students?.branches ?? []).map((b) => b.yearResultsToApprove)),
    '/diagnosis': d.mySections.length,
    '/iep/sessions': d.sessionsNeedingAction.totalCount,
    '/my-children': d.unopenedReports.length,
    '/conversations': d.unopenedConversations.length,
    // The inbox is that of the active branch.
    '/conversations/inbox':
      shown && shown.id === context.activeBranch()?.id ? (d.waitingConversations ?? 0) : 0,
  };
}
