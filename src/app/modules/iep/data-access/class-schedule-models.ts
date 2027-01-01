import type { IepEntry, IepPerson, IepStudent, IepText } from './models';
import type { SessionStatus } from './session-models';

/**
 * DTOs of the Class Schedule (`ClassScheduleMessages.cs` of the API). "Teacher" is who holds a session: its substitute, or else its
 * provider. Days are like `2030-01-16`.
 */

export type ScheduleState = 'None' | 'Draft' | 'Approved';
/** In the order of the groups of a day. */
export const PRIORITIES = ['High', 'Normal', 'Low'] as const;
export type SessionPriority = (typeof PRIORITIES)[number];
export type ScheduleNextStep = 'CopyPreviousWeek' | 'Fill' | 'ChooseDays' | 'Approve';

export interface ScheduleHeader {
  /** The first school day of the week. */
  startDate: string;
  endDate: string;
  /** In the branch. */
  today: string;
  /** The last school day has passed, so nothing changes any more. */
  isOver: boolean;
  state: ScheduleState;
  /** For the approval. Null while the state is `None`. */
  version: number | null;
  approvedBy: IepPerson | null;
  approvedAt: string | null;
  /** Null while the branch has not set it. Then no day is ever full. */
  schoolDayMinutes: number | null;
  /** Null when nothing is left to do: the week is approved with every session placed, or over. */
  nextStep: ScheduleNextStep | null;
}

export interface ScheduleDay {
  date: string;
  /** Also of a day off. */
  isSchoolDay: boolean;
  dayOffNameAr: string | null;
  dayOffNameEn: string | null;
  isPast: boolean;
}

/** A session service of the student's Active IEP. */
export interface ScheduleService {
  id: string;
  service: IepEntry;
  teacher: IepPerson;
  /** Who holds the next session in place of the teacher. */
  substitute: IepPerson | null;
  minutes: number;
  perWeek: number;
  /** How many are still to place this week. */
  left: number;
  /** There is a session that can be placed, also when nothing is left for this week. */
  hasNext: boolean;
}

export interface ScheduleStudent extends IepStudent {
  /** Null without a class, like the class and the programme. */
  gradeId: string | null;
  class: IepText | null;
  programId: string | null;
  /** Empty without an Active IEP. */
  services: ScheduleService[];
}

/** A session in the week. */
export interface ScheduleItem {
  sessionId: string;
  sessionServiceId: string;
  service: IepEntry;
  studentId: string;
  number: number;
  status: SessionStatus;
  day: string;
  room: { id: string; name: string; isActive: boolean } | null;
  priority: SessionPriority;
  /** Its number in the teacher's day, from 1. */
  position: number;
  teacherId: string;
  isSubstitute: boolean;
  minutes: number;
  /** Only the draft puts it there. Else it is in force. */
  isDraft: boolean;
  canChange: boolean;
  canRemove: boolean;
  /** Only of a draft: the code of the refusal that it would get now. */
  problem: string | null;
  /** Its service is a group one, so it can be in a group. */
  isGroupService: boolean;
  /** The same for the sessions of a group, which the teacher runs together; null for none. */
  groupId: string | null;
  version: number;
}

/** A session that is in a group with another one, or could be. */
export interface ScheduleGroupSession {
  sessionId: string;
  student: IepStudent;
  service: IepEntry;
  number: number;
  minutes: number;
  room: ScheduleRoom | null;
  /** The group that it is in now, which it would leave. */
  groupId: string | null;
  version: number;
}

export interface ScheduleGroupChoice {
  groupId: string | null;
  /** The others of the group. */
  members: ScheduleGroupSession[];
  /** Only those that can really come. */
  canJoin: ScheduleGroupSession[];
}

export interface ScheduleTeacherDay {
  date: string;
  /** Without those that were not held, like the minutes. */
  sessions: number;
  minutes: number;
  isAbsent: boolean;
}

export interface ScheduleTeacher extends IepPerson {
  days: ScheduleTeacherDay[];
}

export interface ScheduleGroup {
  id: string;
  nameAr: string;
  nameEn: string;
}

export interface ScheduleRoom {
  id: string;
  name: string;
}

export interface ScheduleWeek {
  schedule: ScheduleHeader;
  days: ScheduleDay[];
  students: ScheduleStudent[];
  items: ScheduleItem[];
  teachers: ScheduleTeacher[];
  /** Those of the students, in the order of the structure. So are the programmes. */
  grades: ScheduleGroup[];
  programs: ScheduleGroup[];
  /** The active ones. */
  rooms: ScheduleRoom[];
}

/** What a change leaves: everything of the week that can be another by it. */
export interface ScheduleEdit {
  schedule: ScheduleHeader;
  /** That of the week before this change. Another one than the page has: somebody else changed the week too. */
  versionBefore: number | null;
  /** Null when it left the week, and of an order. */
  item: ScheduleItem | null;
  /** The sessions beside it. Of an order it is the whole day of the teacher. */
  around: ScheduleItem[];
  /** Null of an order, and when the student is no longer in the week. */
  student: ScheduleStudent | null;
  teachers: ScheduleTeacher[];
}

/** What copying the week before, or filling a week with suggested days, leaves. */
export interface ScheduleWeekPlanned {
  week: ScheduleWeek;
  /** How many sessions got a day. */
  placed: number;
  /** How many are still to place. */
  notPlaced: number;
}

export interface ScheduleRefusal {
  code: string;
  /** Only of a day off. */
  dayOffNameAr: string | null;
  dayOffNameEn: string | null;
}

export interface ScheduleDayChoice {
  date: string;
  /** Null when the session can stand there. */
  refusal: ScheduleRefusal | null;
  /** The Rooms in which it would not fit on that day. */
  fullRoomIds: string[];
}

/** The days of the week for one session: the one that stands there, or the one that would be placed next. */
export interface ScheduleChoice {
  sessionServiceId: string;
  sessionId: string;
  number: number;
  days: ScheduleDayChoice[];
}

/** A session of the week that is still to place. The week has its student, service and teacher. */
export interface ScheduleToPlace {
  sessionServiceId: string;
  /** Null when no day can be suggested. */
  suggestedDay: string | null;
  /** Of the second one of a service, as if the first one stood on its suggested day. */
  days: ScheduleDayChoice[];
}

/** Where a session stands. All of it is sent each time. */
export interface SchedulePlan {
  day: string;
  roomId: string | null;
  priority: SessionPriority;
}

export interface ScheduleMonthDay {
  date: string;
  isSchoolDay: boolean;
  dayOffNameAr: string | null;
  dayOffNameEn: string | null;
  /** Those in force. */
  sessions: number;
}

export interface ScheduleMonthWeek {
  startDate: string;
  endDate: string;
  state: ScheduleState;
  isOver: boolean;
  /** Those that only the draft places. They are in no count of a day. */
  draftPlaces: number;
}

export interface ScheduleMonth {
  today: string;
  /** Each date of the month. */
  days: ScheduleMonthDay[];
  /** Each week that has a day in the month. */
  weeks: ScheduleMonthWeek[];
}

export interface LoggedPlan {
  day: string | null;
  /** The name that the Room had. */
  room: string | null;
  priority: SessionPriority;
}

/** A change of an approved week. */
export interface ScheduleChange {
  id: string;
  /**
   * `Grouped`: it came into a group. `Ungrouped`: it is in none any more, on the same day. `TeacherChanged`: somebody else holds it, on
   * the same day.
   */
  kind:
    'Placed' | 'Changed' | 'Removed' | 'OrderChanged' | 'Grouped' | 'Ungrouped' | 'TeacherChanged';
  by: IepPerson;
  at: string;
  teacher: IepPerson;
  /** Only of another order. Then the rest is null. */
  orderedDay: string | null;
  sessionId: string | null;
  student: IepStudent | null;
  service: IepText | null;
  number: number | null;
  before: LoggedPlan | null;
  after: LoggedPlan | null;
  /** Who held it before; null when it is the same person. */
  teacherBefore: IepPerson | null;
}

/** A place that holds no more, as the refusal of an approval names it. */
export interface PlaceProblem {
  sessionId: string;
  studentId: string;
  day: string;
  code: string;
}
