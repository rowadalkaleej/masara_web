import type { ScheduleRoom } from './class-schedule-models';
import type { IepStudent } from './models';
import type { IepSession } from './session-models';

/** DTOs of the day and the week of who holds sessions, and of the groups that they run (`MyDayMessages.cs` and `SessionGroupMessages.cs` of the API). */

/** A session in the Today list. */
export interface TodaySession {
  student: IepStudent;
  /** Its `canStart` says whether it starts now. */
  session: IepSession;
  room: ScheduleRoom | null;
  /** Why it does not start now, each as the code of the refusal. */
  blockedBy: string[];
}

/** One session, or the Planned sessions of one group, which are started together. */
export interface TodayRow {
  /** Null for a single session. */
  groupId: string | null;
  room: ScheduleRoom | null;
  /** Every session of it does. */
  canStart: boolean;
  /** What is in the way of any of them. Of a group also `iep.sessions.not_yours`: the caller may no longer record all of it. */
  blockedBy: string[];
  /** At least one. */
  sessions: TodaySession[];
}

export interface MyToday {
  /** Null for who holds no sessions. */
  today: string | null;
  /** How many `rows` there are. */
  left: number;
  /** Those of today, then those of earlier days, and last those whose student or Room is busy now. */
  rows: TodayRow[];
  /** Nothing, one session, or several of one group. */
  running: OpenSession[];
  /** Those that are left open too long. */
  leftOpen: OpenSession[];
  /** Complete or Not held, today. */
  done: TodaySession[];
}

export interface MyWeekSession {
  student: IepStudent;
  session: IepSession;
  room: ScheduleRoom | null;
  /** Its number in the day, from 1. */
  position: number;
  /** The same for the sessions of a group; null for none. */
  groupId: string | null;
}

export interface MyWeekDay {
  date: string;
  /** Whether the branch has school on this day of the week, also when it is a day off. */
  isSchoolDay: boolean;
  dayOffNameAr: string | null;
  dayOffNameEn: string | null;
  sessions: MyWeekSession[];
}

export interface MyWeek {
  /** The three dates are null for who holds no sessions. */
  today: string | null;
  startDate: string | null;
  endDate: string | null;
  days: MyWeekDay[];
}

/** A session of a group. What is recorded in it is read and saved as that of any other. */
export interface SessionOfGroup {
  student: IepStudent;
  session: IepSession;
  runningSince: string | null;
  isLeftOpenTooLong: boolean;
}

/** A session of the caller that is open. */
export interface OpenSession extends SessionOfGroup {
  /** Also when the others of the group are finished; null for none. */
  groupId: string | null;
}

export interface SessionGroup {
  id: string;
  room: ScheduleRoom | null;
  /** Those that the caller may record, by the name of the student. */
  sessions: SessionOfGroup[];
}
