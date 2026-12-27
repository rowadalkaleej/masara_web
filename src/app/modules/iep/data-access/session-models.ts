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

/**
 * How many sessions a session service has. The API says `canAddSession` too. It is left out: the button is on the service, which has
 * all of that rule in the IEP itself and does not wait for this answer.
 */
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

/** A session stands in the week, or in the list of those without a day. */
export type SessionPlace = 'week' | 'list';

/** Why the day of a session was not saved. */
export interface DayRefusal {
  session: IepSession;
  /** Where it stood when its day was sent. */
  place: SessionPlace;
  key: string;
  /** What the API says beside the code. */
  args?: Record<string, unknown>;
  /** The session cannot have this day. It is said at the field while that is there. */
  isOfTheDay: boolean;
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
