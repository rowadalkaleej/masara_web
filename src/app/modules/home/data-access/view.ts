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
    ...(d.diagnosis?.branches ?? []).map((b) => b.branchId),
    ...(d.diagnosis?.toDecide ?? []).map((x) => x.student.branchId),
    ...(d.diagnosis?.suspected ?? []).map((x) => x.student.branchId),
    ...(d.diagnosis?.due ?? []).map((x) => x.student.branchId),
  ]);
}

/** Counts for the menu, keyed by route: score entry, results, evaluation tasks, the parent's children. */
export function badgeCounts(d: HomeData): Record<string, number> {
  const sum = (values: (number | null | undefined)[]) =>
    values.reduce<number>((n, v) => n + (v ?? 0), 0);
  return {
    '/students/scores':
      (d.students?.teaching ?? []).filter((t) => t.entered < t.students).length +
      sum((d.students?.branches ?? []).map((b) => b.sheetsToApprove)),
    '/students/results': sum((d.students?.branches ?? []).map((b) => b.yearResultsToApprove)),
    '/diagnosis/tasks': d.sections.length,
    '/diagnosis': (d.diagnosis?.toDecide.length ?? 0) + (d.diagnosis?.suspected.length ?? 0),
    '/my-children': d.questionnaires.length,
  };
}
