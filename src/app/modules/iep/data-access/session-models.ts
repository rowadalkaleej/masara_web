import type { IepEntry, IepPerson, IepStudent } from './models';

/** DTOs of the sessions of an IEP (`IepSessionMessages.cs` of the API). A session has a day at most, and never a clock time. */

export type SessionStatus = 'Planned' | 'Draft' | 'Incomplete' | 'Complete' | 'NotHeld';

export interface IepSession {
  id: string;
  /** The session service on the IEP. */
  sessionServiceId: string;
  service: IepEntry;
  /** Its place in the service: the 3 of "Session 3 of 24". */
  number: number;
  /** The total sessions of the service: the 24. */
  total: number | null;
  provider: IepPerson;
  minutes: number;
  /** Null while it has no day. */
  plannedDate: string | null;
  status: SessionStatus;
  priority: 'High' | 'Normal' | 'Low';
  /** The caller is its provider. */
  isMine: boolean;
  /** Of the session alone. That of the IEP does not move with it. */
  version: number;
}

export interface IepSessionDay {
  date: string;
  /** Whether the branch has school on this day of the week, also when it is a day off. */
  isSchoolDay: boolean;
  dayOffName: string | null;
  sessions: IepSession[];
}

/** How many sessions a session service has. */
export interface IepServiceSessions {
  /** The session service on the IEP. */
  id: string;
  service: IepEntry;
  provider: IepPerson;
  total: number | null;
  sessions: number;
  withDay: number;
  withoutDay: number;
  hasEnded: boolean;
  canAddSession: boolean;
}

/** One school week. */
export interface IepSessionWeek {
  /** Its first school day in the branch, and its last. Null for an IEP that was never activated. */
  startDate: string | null;
  endDate: string | null;
  days: IepSessionDay[];
  services: IepServiceSessions[];
  canSetDays: boolean;
}

/** The caller's sessions with one student. */
export interface MyStudentSessions {
  student: IepStudent;
  iepId: string;
  sessions: number;
  withoutDay: number;
  /** From today on, and the earlier ones that are still Planned. */
  withDay: number;
  /** The first of these: from today on by day, and then the earlier ones. */
  next: IepSession[];
}
