import {
  PRIORITIES,
  ScheduleEdit,
  ScheduleGroup,
  ScheduleItem,
  ScheduleStudent,
  ScheduleTeacher,
  ScheduleWeek,
} from './class-schedule-models';

/** What the page works out of a week by itself. Nothing here asks the API. */

/** The tab of the students without a class. */
export const WITHOUT_CLASS = 'none';
/** How many colours there are for services: `--service-1-bg` and so on in `styles.scss`. */
const COLOURS = 8;

export interface ScheduleFilters {
  programId: string | null;
  /** The id of a Grade, or `WITHOUT_CLASS`. */
  grade: string | null;
  teacherId: string | null;
}

/** What tells a session, its student and who holds it. */
export type SessionParts = Pick<ScheduleItem, 'sessionId' | 'studentId' | 'teacherId'>;

const compared = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export const gradeOf = (student: ScheduleStudent): string => student.gradeId ?? WITHOUT_CLASS;

export const leftOf = (students: readonly ScheduleStudent[]): number =>
  students.flatMap((s) => s.services).reduce((n, s) => n + s.left, 0);

/** The id when the list has it. The address can name what this week or this branch does not have. */
export const known = (id: string | undefined, list: readonly { id: string }[]): string | null =>
  id && list.some((one) => one.id === id) ? id : null;

/** The students that the filters leave. Each keeps everything that they have in the week. */
export function studentsOf(
  week: ScheduleWeek,
  { programId, grade, teacherId }: ScheduleFilters,
): ScheduleStudent[] {
  const withTeacher = new Set(
    week.items.filter((i) => i.teacherId === teacherId).map((i) => i.studentId),
  );
  return week.students.filter(
    (s) =>
      (!programId || s.programId === programId) &&
      (!grade || gradeOf(s) === grade) &&
      (!teacherId ||
        withTeacher.has(s.id) ||
        s.services.some((v) => v.teacher.id === teacherId || v.substitute?.id === teacherId)),
  );
}

/** Who has a session with one of these students, or gives them a service. */
export function teachersOf(week: ScheduleWeek, filters: ScheduleFilters): ScheduleTeacher[] {
  const { programId, grade, teacherId } = filters;
  if (!programId && !grade) return week.teachers.filter((t) => !teacherId || t.id === teacherId);
  const students = studentsOf(week, filters);
  const ids = new Set(students.map((s) => s.id));
  const wanted = new Set([
    ...week.items.filter((i) => ids.has(i.studentId)).map((i) => i.teacherId),
    ...students.flatMap((s) => s.services).flatMap((v) => [v.teacher.id, v.substitute?.id]),
  ]);
  return week.teachers.filter((t) => wanted.has(t.id) && (!teacherId || t.id === teacherId));
}

export interface GradeTab {
  id: string;
  /** Null of the students without a class. */
  grade: ScheduleGroup | null;
  left: number;
}

/** A tab for each Grade that has one of these students, in the order of the structure. */
export function tabsOf(week: ScheduleWeek, students: readonly ScheduleStudent[]): GradeTab[] {
  const tab = (id: string, grade: ScheduleGroup | null): GradeTab[] => {
    const there = students.filter((s) => gradeOf(s) === id);
    return there.length ? [{ id, grade, left: leftOf(there) }] : [];
  };
  return [...week.grades.flatMap((g) => tab(g.id, g)), ...tab(WITHOUT_CLASS, null)];
}

/** The class with the colour of each service, by its place among those of the week by name. It is the same in both languages. */
export function coloursOf({ items, students }: ScheduleWeek): ReadonlyMap<string, string> {
  const services = new Map(
    [...items, ...students.flatMap((s) => s.services)].map(({ service }) => [service.id, service]),
  );
  return new Map(
    [...services.values()]
      .sort((a, b) => compared(a.nameEn, b.nameEn) || compared(a.id, b.id))
      .map(({ id }, at) => [id, `service-${(at % COLOURS) + 1}`]),
  );
}

export const cellKey = (studentId: string, day: string): string => `${studentId}|${day}`;

/** The sessions by `cellKey`, each cell by the name of the service and then by number. */
export function cellsOf(items: readonly ScheduleItem[]): ReadonlyMap<string, ScheduleItem[]> {
  const cells = new Map<string, ScheduleItem[]>();
  const sorted = [...items].sort(
    (a, b) => compared(a.service.nameEn, b.service.nameEn) || a.number - b.number,
  );
  for (const item of sorted) {
    const key = cellKey(item.studentId, item.day);
    cells.set(key, [...(cells.get(key) ?? []), item]);
  }
  return cells;
}

/** The students with whom a session is in a group. */
export function groupedWith(
  { groupId, sessionId }: ScheduleItem,
  { items, students }: Pick<ScheduleWeek, 'items' | 'students'>,
): ScheduleStudent[] {
  if (!groupId) return [];
  const ids = items
    .filter((i) => i.groupId === groupId && i.sessionId !== sessionId)
    .map((i) => i.studentId);
  return students.filter((s) => ids.includes(s.id));
}

/** The list of a teacher's day. */
export const dayListOf = (
  items: readonly ScheduleItem[],
  teacherId: string,
  day: string,
): ScheduleItem[] =>
  items
    .filter((i) => i.teacherId === teacherId && i.day === day)
    .sort((a, b) => a.position - b.position);

/** A day in an order that the API does not have yet, numbered as it will be: a priority stays a group. */
export function inOrder(list: readonly ScheduleItem[], ids: readonly string[]): ScheduleItem[] {
  const placeOf = ({ sessionId }: ScheduleItem) =>
    ids.includes(sessionId) ? ids.indexOf(sessionId) : ids.length;
  return [...list]
    .sort(
      (a, b) =>
        PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority) || placeOf(a) - placeOf(b),
    )
    .map((item, at) => ({ ...item, position: at + 1 }));
}

/**
 * The order once a session changed places with the next one before or after it in its priority; null when there is none. One that is
 * no longer Planned keeps its number, so the others pass over it.
 */
export function movedBy(
  list: readonly ScheduleItem[],
  sessionId: string,
  step: 1 | -1,
): string[] | null {
  const from = list.findIndex((i) => i.sessionId === sessionId);
  const item = list[from];
  if (item?.status !== 'Planned') return null;
  const isOfGroup = (at: number) => list[at]?.priority === item.priority;
  let to = from + step;
  while (isOfGroup(to) && list[to].status !== 'Planned') to += step;
  if (!isOfGroup(to)) return null;
  const ids = list.map((i) => i.sessionId);
  [ids[from], ids[to]] = [ids[to], ids[from]];
  return ids;
}

/** The week after a change, without reading it again. @param before The session as it was; null when only an order changed. */
export function withEdit(
  week: ScheduleWeek,
  { schedule, item, around, student, teachers }: ScheduleEdit,
  before: SessionParts | null,
): ScheduleWeek {
  const changed = new Map([...around, ...(item ? [item] : [])].map((i) => [i.sessionId, i]));
  const items = [
    ...week.items.filter((i) => i.sessionId !== before?.sessionId && !changed.has(i.sessionId)),
    ...changed.values(),
  ];
  const byId = new Map(week.teachers.map((t) => [t.id, t]));
  // The answer has whoever is concerned and still in the week.
  if (before) byId.delete(before.teacherId);
  for (const teacher of teachers) byId.set(teacher.id, teacher);
  return {
    ...week,
    schedule,
    items,
    teachers: [...byId.values()].sort(
      (a, b) => compared(a.fullName, b.fullName) || compared(a.id, b.id),
    ),
    students: student
      ? week.students.map((s) => (s.id === student.id ? student : s))
      : week.students.filter((s) => s.id !== before?.studentId),
    // A free day before the first school day is there only while a session stands on it.
    days: week.days.filter(
      (d) => d.date >= schedule.startDate || items.some((i) => i.day === d.date),
    ),
  };
}
