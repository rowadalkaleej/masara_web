import type { ScheduleRoom } from './class-schedule-models';
import type { IepStudent } from './models';
import type { IepSession, SessionNeedingAction } from './session-models';

/** DTOs of the day and the week of who holds sessions (`MyDayMessages.cs` of the API). */

/** A session in the Today list. */
export interface TodaySession {
  student: IepStudent;
  /** Its `canStart` says whether it starts now. */
  session: IepSession;
  room: ScheduleRoom | null;
  /** Why it does not start now, each as the code of the refusal. */
  blockedBy: string[];
}

export interface MyToday {
  /** Null for who holds no sessions. */
  today: string | null;
  /** How many `sessions` there are. */
  left: number;
  /** Those of today, then those of earlier days, and last those whose student or Room is busy now. */
  sessions: TodaySession[];
  running: SessionNeedingAction | null;
  /** Those that are left open too long. */
  leftOpen: SessionNeedingAction[];
  /** Complete or Not held, today. */
  done: TodaySession[];
}

export interface MyWeekSession {
  student: IepStudent;
  session: IepSession;
  room: ScheduleRoom | null;
  /** Its number in the day, from 1. */
  position: number;
}

export interface MyWeekDay {
  date: string;
  /** Whether the branch has school on this day of the week, also when it is a day off. */
  isSchoolDay: boolean;
  dayOffName: string | null;
  sessions: MyWeekSession[];
}

export interface MyWeek {
  /** The three dates are null for who holds no sessions. */
  today: string | null;
  startDate: string | null;
  endDate: string | null;
  days: MyWeekDay[];
}
