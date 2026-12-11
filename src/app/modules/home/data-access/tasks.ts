import { HomeData } from './models';

/** A name in both languages. */
export interface Bilingual {
  ar: string;
  en: string;
}

export type TaskKind =
  | 'enterMarks'
  | 'approveSheets'
  | 'approveYearResults'
  | 'decideEvaluation'
  | 'verifySuspected'
  | 'reevaluationDue'
  | 'reportExpires'
  | 'fillSection'
  | 'returnedSection'
  | 'branchWithoutManager'
  | 'parentQuestionnaire';

/** One thing the signed-in user has to do, built from the home parts (role dashboards W2). */
export interface HomeTask {
  kind: TaskKind;
  /** What it is about: subject, student, branch (shown as the title's second half). */
  about: Bilingual;
  /** The line under the title: group, student, type (data, both languages). */
  detail: Bilingual;
  /** A translated note added to that line (`home.notes.*`), e.g. "4 of 7 left". */
  note?: { key: string; params: Record<string, number> };
  /** ISO date (yyyy-mm-dd) it is due, or null for "now". */
  due: string | null;
  /** How many items the row stands for (sheets, results); 1 for a single item. */
  count: number;
  /** Red when sent back or overdue, gold when waiting for the user, plain otherwise. */
  tone: 'red' | 'gold' | 'plain';
  link: unknown[];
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

/** Branch names known to the page: from the organization overview, else from the user's own branches. */
export type BranchNames = ReadonlyMap<string, Bilingual>;

/** Builds the task list from every part the user received. Pure, so it is tested without HTTP. */
export function buildTasks(data: HomeData, branches: BranchNames): HomeTask[] {
  const tasks: HomeTask[] = [];
  const branch = (id: string) => branches.get(id) ?? both('—', '—');
  const studentFile = (id: string): Pick<HomeTask, 'link' | 'queryParams'> => ({
    link: ['/students', id],
    queryParams: { tab: 'diagnosis' },
  });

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
    if (b.yearResultsToApprove) {
      tasks.push({
        kind: 'approveYearResults',
        about: branch(b.branchId),
        detail: both('', ''),
        note: { key: 'home.notes.yearResults', params: { n: b.yearResultsToApprove } },
        due: null,
        count: b.yearResultsToApprove,
        tone: 'gold',
        link: ['/students/results'],
      });
    }
  }

  for (const e of data.diagnosis?.toDecide ?? []) {
    tasks.push({
      kind: 'decideEvaluation',
      about: both(e.student.nameAr, e.student.nameEn),
      detail: both(e.typeNameAr, e.typeNameEn),
      note: { key: 'home.notes.weakPoints', params: { n: e.weakPoints } },
      due: null,
      count: 1,
      tone: 'gold',
      link: ['/diagnosis/evaluations', e.evaluationId],
    });
  }

  for (const s of data.diagnosis?.suspected ?? []) {
    tasks.push({
      kind: 'verifySuspected',
      about: both(s.student.nameAr, s.student.nameEn),
      detail: both(s.diagnosisNameAr, s.diagnosisNameEn),
      due: null,
      count: 1,
      tone: 'gold',
      ...studentFile(s.student.id),
    });
  }

  for (const d of data.diagnosis?.due ?? []) {
    tasks.push({
      kind: d.reportExpires ? 'reportExpires' : 'reevaluationDue',
      about: both(d.student.nameAr, d.student.nameEn),
      detail: both(d.diagnosisNameAr, d.diagnosisNameEn),
      due: d.dueOn,
      count: 1,
      tone: 'plain',
      ...studentFile(d.student.id),
    });
  }

  for (const s of data.sections) {
    const returned = s.status === 'Returned';
    tasks.push({
      kind: returned ? 'returnedSection' : 'fillSection',
      about: both(s.disciplineNameAr, s.disciplineNameEn),
      detail: both(
        `${s.studentNameAr} · ${s.typeNameAr}`,
        `${s.studentNameEn ?? s.studentNameAr} · ${s.typeNameEn}`,
      ),
      note: { key: 'home.notes.answered', params: { done: s.answeredCount, total: s.itemCount } },
      due: null,
      count: 1,
      tone: returned ? 'red' : 'gold',
      link: ['/diagnosis/evaluations', s.evaluationId],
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

  const children = new Map(data.children.map((c) => [c.studentId, c]));
  for (const q of data.questionnaires) {
    const child = children.get(q.studentId);
    tasks.push({
      kind: 'parentQuestionnaire',
      about: both(child?.fullNameAr, child?.fullNameEn),
      detail: both(q.typeNameAr, q.typeNameEn),
      due: null,
      count: 1,
      tone: 'gold',
      link: ['/my-children', q.studentId],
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

/** The "needs my action" list of the D1 dashboard: one row per kind with the total count. */
export function summarizeTasks(tasks: readonly HomeTask[]): HomeTask[] {
  const byKind = new Map<TaskKind, HomeTask[]>();
  for (const t of tasks) {
    byKind.set(t.kind, [...(byKind.get(t.kind) ?? []), t]);
  }
  return [...byKind.values()].map((list) =>
    list.length === 1
      ? list[0]
      : {
          ...list[0],
          count: list.reduce((n, t) => n + t.count, 0),
          about: {
            ar:
              list
                .map((t) => t.about.ar)
                .slice(0, 2)
                .join('، ') + (list.length > 2 ? ` +${list.length - 2}` : ''),
            en:
              list
                .map((t) => t.about.en)
                .slice(0, 2)
                .join(', ') + (list.length > 2 ? ` +${list.length - 2}` : ''),
          },
          detail: { ar: '', en: '' },
          note: undefined,
          link: SUMMARY_LINKS[list[0].kind] ?? list[0].link,
          queryParams: undefined,
        },
  );
}

/** Where a summarized row goes when it stands for several items. */
const SUMMARY_LINKS: Partial<Record<TaskKind, unknown[]>> = {
  decideEvaluation: ['/diagnosis/tasks'],
  fillSection: ['/diagnosis/tasks'],
  returnedSection: ['/diagnosis/tasks'],
  verifySuspected: ['/diagnosis'],
  reevaluationDue: ['/diagnosis/reports'],
  reportExpires: ['/diagnosis/reports'],
  branchWithoutManager: ['/organization/branches'],
  parentQuestionnaire: ['/my-children'],
};
