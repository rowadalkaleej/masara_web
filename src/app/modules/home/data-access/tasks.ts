import { QUESTIONS_FRAGMENT, objectiveFragment } from '@core';
import { joinNames } from '@shared';
import { HomeData, HomePart, YearResultsWaiting } from './models';

/** A name in both languages. */
export interface Bilingual {
  ar: string;
  en: string;
}

export type TaskKind =
  | 'returnedSection'
  | 'fillSection'
  | 'rejectedObjective'
  | 'recordSession'
  | 'finishSession'
  | 'completeSession'
  | 'moreSessions'
  | 'reviewObjective'
  | 'objectiveWithoutSession'
  | 'checkObjective'
  | 'enterMarks'
  | 'approveSheets'
  | 'approveYearResults'
  | 'branchWithoutManager'
  | 'noHeadSupervisor'
  | 'branchWithoutSupervisor'
  | 'decideAppointment'
  | 'uncoveredCareTeam'
  | 'answerQuestions'
  | 'doActivities'
  | 'readReport'
  | 'publishReport';

/** One thing the signed-in user has to do, built from the home parts (role dashboards W2). */
export interface HomeTask {
  kind: TaskKind;
  /** Its title, when that of the kind (`home.tasks.*`) does not say enough. */
  titleKey?: string;
  /** The words of its button, when those of the kind (`home.actions.*`) do not fit. */
  actionKey?: string;
  /** What it is about: subject, branch (shown as the title's second half). Two of them are those of `joinNames`. */
  about: Bilingual;
  /** The line under the title: group, branch code (data, both languages). */
  detail: Bilingual;
  /** A translated note added to that line (`home.notes.*`), e.g. "4 of 7 left". */
  note?: { key: string; params: Record<string, number> };
  /** The first and the last day that it is about, added to that line too. */
  period?: { from: string; to: string };
  /** The day since which it waits (yyyy-mm-dd), added to that line too. */
  since?: string;
  /** What someone wrote about it, shown as it is: why a section was returned, or an objective rejected. */
  reason?: string;
  /** The text of a reason that nobody wrote (`home.rejectCodes.*`). */
  reasonKey?: string;
  /** ISO date (yyyy-mm-dd) it is due, or null for "now". */
  due: string | null;
  /** How many items the row stands for (sheets, results, uncovered specializations); 1 for a single item. */
  count: number;
  /** Red when overdue or missing, gold when waiting for the user, plain otherwise. */
  tone: 'red' | 'gold' | 'plain';
  link: unknown[];
  /** The part of that page it is about. */
  fragment?: string;
  queryParams?: Record<string, string>;
}

export type TaskGroupKey = 'late' | 'today' | 'week' | 'later';

export interface TaskGroup {
  key: TaskGroupKey;
  tasks: HomeTask[];
}

const both = (ar: string | null | undefined, en: string | null | undefined): Bilingual => ({
  ar: ar ?? en ?? '—',
  en: en ?? ar ?? '—',
});

/** What a session of the user waits for. */
const SESSION_TASKS = {
  Planned: 'recordSession',
  Draft: 'finishSession',
  Incomplete: 'completeSession',
} as const satisfies Record<string, TaskKind>;

/** What an objective of the user waits for, by the kind on their attention list. */
const OBJECTIVE_TASKS: Partial<Record<string, TaskKind>> = {
  NoImprovement: 'reviewObjective',
  NoSession: 'objectiveWithoutSession',
  CheckDue: 'checkObjective',
};

/** Branch names known to the page: from the organization overview, else from the user's own branches. */
export type BranchNames = ReadonlyMap<string, Bilingual>;

/** The parts that tasks come from. */
const TASK_PARTS: readonly HomePart[] = [
  'students',
  'overview',
  'appointmentsToDecide',
  'uncoveredCareTeams',
  'mySections',
  'myPendingObjectives',
  'sessionsNeedingAction',
  'worthALook',
  'reportsOfWhoLeft',
  'children',
  'parentItemsToAnswer',
  'activitiesToDo',
  'unopenedReports',
];

/** Whether there can be more tasks than those that `buildTasks` makes, because a part could not be read. */
export function tasksFailed(data: HomeData): boolean {
  return data.failed.some((part) => TASK_PARTS.includes(part));
}

/** Builds the task list from every part the user received. Pure, so it is tested without HTTP. */
export function buildTasks(data: HomeData, branches: BranchNames): HomeTask[] {
  const tasks: HomeTask[] = [];
  const branch = (id: string) => branches.get(id) ?? both('—', '—');

  // First, because the API lists the returned ones first.
  for (const s of data.mySections) {
    const returned = s.state === 'Returned';
    tasks.push({
      kind: returned ? 'returnedSection' : 'fillSection',
      about: both(s.discipline.nameAr, s.discipline.nameEn),
      detail: both(s.student.fullNameAr, s.student.fullNameEn),
      reason: s.returnReason ?? undefined,
      due: null,
      count: 1,
      tone: returned ? 'red' : 'gold',
      link: ['/diagnosis/sections', s.sectionId],
    });
  }

  for (const o of data.myPendingObjectives) {
    tasks.push({
      kind: 'rejectedObjective',
      about: both(o.performance.ar, o.performance.en),
      detail: both(o.student.fullNameAr, o.student.fullNameEn),
      reason: o.rejectReason ?? undefined,
      ...(o.rejectCode && { reasonKey: `home.rejectCodes.${o.rejectCode}` }),
      due: null,
      count: 1,
      tone: 'red',
      link: ['/iep/ieps', o.iepId],
      fragment: objectiveFragment(o.objectiveId),
    });
  }

  const { items: sessions, totalCount } = data.sessionsNeedingAction;
  for (const { student, session: s } of sessions) {
    // One that was recorded keeps its number when the total goes below it.
    const isWithinTotal = s.total !== null && s.number <= s.total;
    tasks.push({
      kind: SESSION_TASKS[s.status],
      about: both(student.fullNameAr, student.fullNameEn),
      detail: both(s.service.nameAr, s.service.nameEn),
      note: isWithinTotal
        ? { key: 'home.notes.session', params: { number: s.number, total: s.total! } }
        : { key: 'home.notes.sessionAlone', params: { number: s.number } },
      due: null,
      count: 1,
      tone: 'gold',
      link: ['/iep/sessions', s.id],
    });
  }
  const moreSessions = totalCount - sessions.length;
  if (moreSessions > 0) {
    tasks.push({
      kind: 'moreSessions',
      about: both('', ''),
      detail: both('', ''),
      note: { key: 'home.notes.moreSessions', params: { n: moreSessions } },
      due: null,
      count: moreSessions,
      tone: 'gold',
      link: ['/iep/sessions'],
    });
  }

  // Names no diagnosis and no result: the page of the IEP says why, and there it is answered.
  for (const item of data.worthALook) {
    const kind = OBJECTIVE_TASKS[item.kind];
    if (!kind) continue;
    tasks.push({
      kind,
      about: both(item.objective.ar, item.objective.en),
      detail: both(item.student.fullNameAr, item.student.fullNameEn),
      since: item.since,
      due: null,
      count: 1,
      tone: 'gold',
      link: ['/iep/ieps', item.iepId],
      fragment: objectiveFragment(item.subjectId),
    });
  }

  for (const {
    reportId,
    term,
    versionNumber,
    student,
    firstDay,
    lastDay,
  } of data.reportsOfWhoLeft) {
    tasks.push({
      kind: 'publishReport',
      about: both(student.fullNameAr, student.fullNameEn),
      detail: term ? both(term.name.ar, term.name.en) : both('', ''),
      ...(versionNumber > 1 && { note: { key: 'home.notes.updatedVersion', params: {} } }),
      period: { from: firstDay, to: lastDay },
      due: null,
      count: 1,
      tone: 'gold',
      link: ['/iep/reports', reportId],
    });
  }

  for (const s of data.students?.teaching ?? []) {
    const left = s.students - s.entered;
    if (left <= 0) {
      continue;
    }
    tasks.push({
      kind: 'enterMarks',
      about: both(s.subjectNameAr, s.subjectNameEn),
      detail: both(s.groupNameAr, s.groupNameEn),
      note: { key: 'home.notes.left', params: { left, total: s.students } },
      due: s.termEndDate,
      count: left,
      tone: 'gold',
      link: ['/students/scores'],
    });
  }

  for (const b of data.students?.branches ?? []) {
    if (b.sheetsToApprove) {
      tasks.push({
        kind: 'approveSheets',
        about: branch(b.branchId),
        detail: both('', ''),
        note: { key: 'home.notes.sheets', params: { n: b.sheetsToApprove } },
        due: null,
        count: b.sheetsToApprove,
        tone: 'gold',
        link: ['/students/scores'],
      });
    }
  }

  // The newest year first. Within a year and a branch the first group is where the row leads.
  const waiting = new Map<string, YearResultsWaiting[]>();
  for (const group of data.students?.yearResultsWaiting ?? []) {
    const key = `${group.academicYearId} ${group.branchId}`;
    waiting.set(key, [...(waiting.get(key) ?? []), group]);
  }
  for (const groups of waiting.values()) {
    const [first] = groups;
    const n = groups.reduce((sum, { count }) => sum + count, 0);
    tasks.push({
      kind: 'approveYearResults',
      about: branch(first.branchId),
      detail: both(first.yearNameAr, first.yearNameEn),
      note: { key: 'home.notes.yearResults', params: { n } },
      due: null,
      count: n,
      tone: 'gold',
      link: ['/students/results'],
      queryParams: {
        inBranch: first.branchId,
        year: first.academicYearId,
        group: first.groupId,
      },
    });
  }

  for (const b of data.overview?.branches ?? []) {
    if (b.isActive && !b.managerName) {
      tasks.push({
        kind: 'branchWithoutManager',
        about: both(b.nameAr, b.nameEn),
        detail: both(b.code, b.code),
        due: null,
        count: 1,
        tone: 'red',
        link: ['/organization/branches', b.id],
      });
    }
  }

  // Both are appointed on the page of a user, so they lead to the users: for a branch while working in it, which offers it first.
  const supervision = data.overview?.supervision;
  if (supervision && !supervision.hasHeadSupervisor) {
    tasks.push({
      kind: 'noHeadSupervisor',
      about: both('', ''),
      detail: both('', ''),
      due: null,
      count: 1,
      tone: 'red',
      link: ['/identity/users'],
    });
  }
  for (const b of data.overview?.branches ?? []) {
    if (!supervision?.branchIdsWithoutSupervisor.includes(b.id)) continue;
    const waits = supervision.branchIdsWithWaitingAppointment.includes(b.id);
    tasks.push({
      kind: 'branchWithoutSupervisor',
      about: both(b.nameAr, b.nameEn),
      detail: both(b.code, b.code),
      note: waits ? { key: 'home.notes.appointmentWaits', params: {} } : undefined,
      actionKey: waits ? 'home.actions.openUsers' : undefined,
      due: null,
      count: 1,
      tone: 'red',
      link: ['/identity/users'],
      queryParams: { inBranch: b.id },
    });
  }

  for (const { user, branch: b } of data.appointmentsToDecide) {
    tasks.push({
      kind: 'decideAppointment',
      about: both(user.fullName, user.fullNameEn),
      detail: both(b.nameAr, b.nameEn),
      due: null,
      count: 1,
      tone: 'gold',
      link: ['/identity/supervisor-appointments'],
    });
  }

  // Names no diagnosis: the required specializations would tell.
  for (const { student: s, missingCount } of data.uncoveredCareTeams) {
    tasks.push({
      kind: 'uncoveredCareTeam',
      about: both(s.fullNameAr, s.fullNameEn),
      detail: both(s.studentNumber, s.studentNumber),
      note: { key: 'home.notes.uncovered', params: { n: missingCount } },
      due: null,
      count: missingCount,
      tone: 'gold',
      link: ['/diagnosis/students', s.id],
    });
  }

  for (const child of data.children) {
    const toAnswer = data.parentItemsToAnswer.find((p) => p.studentId === child.studentId);
    if (!toAnswer?.itemCount) continue;
    // Names no diagnosis either.
    tasks.push({
      kind: 'answerQuestions',
      about: both(child.fullNameAr, child.fullNameEn),
      detail: both('', ''),
      note: { key: 'home.notes.questions', params: { n: toAnswer.itemCount } },
      due: null,
      count: toAnswer.itemCount,
      tone: 'gold',
      link: ['/my-children', child.studentId],
      fragment: QUESTIONS_FRAGMENT,
    });
  }

  for (const { studentId, reportId, isUpdated, firstDay, lastDay } of data.unopenedReports) {
    const child = data.children.find((c) => c.studentId === studentId);
    if (!child) continue;
    tasks.push({
      kind: 'readReport',
      ...(isUpdated && { titleKey: 'home.reports.readUpdated' }),
      about: both(child.fullNameAr, child.fullNameEn),
      detail: both('', ''),
      period: { from: firstDay, to: lastDay },
      due: null,
      count: 1,
      tone: 'gold',
      link: ['/my-children', studentId, 'reports', reportId],
    });
  }

  for (const request of data.activitiesToDo) {
    const child = data.children.find((c) => c.studentId === request.studentId);
    if (!child) continue;
    tasks.push({
      kind: 'doActivities',
      about: both(child.fullNameAr, child.fullNameEn),
      detail: both(request.title, request.title),
      note: { key: 'home.notes.activities', params: { n: request.count } },
      due: null,
      count: request.count,
      tone: 'gold',
      link: ['/conversations', request.conversationId],
    });
  }

  return tasks;
}

/** yyyy-mm-dd of a date in local time. */
export function isoDay(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/** Late / today (also undated) / this week (7 days) / later, soonest first, empty groups left out. */
export function groupTasks(tasks: readonly HomeTask[], today: Date): TaskGroup[] {
  const day = isoDay(today);
  const week = new Date(today);
  week.setDate(week.getDate() + 7);
  const weekDay = isoDay(week);
  const key = (t: HomeTask): TaskGroupKey =>
    t.due === null || t.due === day
      ? 'today'
      : t.due < day
        ? 'late'
        : t.due <= weekDay
          ? 'week'
          : 'later';
  const order: TaskGroupKey[] = ['late', 'today', 'week', 'later'];
  return order
    .map((k) => ({
      key: k,
      tasks: tasks
        .filter((t) => key(t) === k)
        .map((t) => (k === 'late' ? { ...t, tone: 'red' as const } : t))
        .sort((a, b) => (a.due ?? '').localeCompare(b.due ?? '')),
    }))
    .filter((g) => g.tasks.length > 0);
}

/** These keep a row each: every row opens a page of its own, and no page lists them together. */
const NEVER_SUMMARIZED: readonly TaskKind[] = [
  'returnedSection',
  'fillSection',
  'rejectedObjective',
  'recordSession',
  'finishSession',
  'completeSession',
  'moreSessions',
  'reviewObjective',
  'objectiveWithoutSession',
  'checkObjective',
  'approveYearResults',
  'uncoveredCareTeam',
  'branchWithoutSupervisor',
  'doActivities',
  'readReport',
  'publishReport',
];

const firstTwo = (names: readonly string[], comma: string): string =>
  joinNames(names.slice(0, 2), comma) + (names.length > 2 ? ` +${names.length - 2}` : '');

/** The "needs my action" list of the D1 dashboard: one row per kind with the total count. */
export function summarizeTasks(tasks: readonly HomeTask[]): HomeTask[] {
  const byKind = new Map<TaskKind, HomeTask[]>();
  for (const t of tasks) {
    byKind.set(t.kind, [...(byKind.get(t.kind) ?? []), t]);
  }
  return [...byKind.values()].flatMap((list) =>
    list.length === 1 || NEVER_SUMMARIZED.includes(list[0].kind)
      ? list
      : {
          ...list[0],
          count: list.reduce((n, t) => n + t.count, 0),
          about: {
            ar: firstTwo(
              list.map((t) => t.about.ar),
              '، ',
            ),
            en: firstTwo(
              list.map((t) => t.about.en),
              ', ',
            ),
          },
          detail: { ar: '', en: '' },
          note: undefined,
          link: SUMMARY_LINKS[list[0].kind] ?? list[0].link,
        },
  );
}

/** Where a summarized row goes when it stands for several items. */
const SUMMARY_LINKS: Partial<Record<TaskKind, unknown[]>> = {
  branchWithoutManager: ['/organization/branches'],
};
