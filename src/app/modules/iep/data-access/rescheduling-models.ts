import type { ScheduleDayChoice, ScheduleRefusal, SessionPriority } from './class-schedule-models';
import type { IepEntry, IepPerson, IepStudent } from './models';

/** DTOs of the sessions that need rescheduling (`ReschedulingMessages.cs` of the API). Days are like `2030-01-16`. */

export type ReschedulingReasonCode =
  'DayOff' | 'StaffAbsent' | 'AfterEnd' | 'StaffLeft' | 'DayFull';

export interface ReschedulingReason {
  code: ReschedulingReasonCode;
  /** Only of a day off. */
  dayOffNameAr: string | null;
  dayOffNameEn: string | null;
}

/** A planned session whose day can no longer hold. It keeps its day until a Supervisor decides. */
export interface ReschedulingItem {
  sessionId: string;
  iepId: string;
  student: IepStudent;
  service: IepEntry;
  day: string;
  priority: SessionPriority;
  minutes: number;
  /** Who holds it. */
  teacher: IepPerson;
  /** At least one. */
  reasons: ReschedulingReason[];
  /** Null when nothing says it. */
  waitingSince: string | null;
  version: number;
}

/** Somebody else who can hold the session on the day that it has. */
export interface ReschedulingTeacher {
  person: IepPerson;
  /** It is their own session: the substitute is taken off. */
  isProvider: boolean;
  /** Null when they can on that day. */
  refusal: ScheduleRefusal | null;
}

/** What can be done with one of them, beside marking it as Not held. */
export interface ReschedulingChoice {
  sessionId: string;
  /** Empty when nobody can hold it on its day. */
  teachers: ReschedulingTeacher[];
  /** Who can hold it on another day. Empty while it stays with who holds it now. */
  holders: IepPerson[];
  /** Whom `days` are for. Null while somebody has to be chosen first, because the provider is not on the care team. */
  holderId: string | null;
  /** The first school day of the week that `days` are of. */
  startDate: string;
  endDate: string;
  suggestedDay: string | null;
  days: ScheduleDayChoice[];
}
