import type { Iep, IepPerson, IepText } from './models';

/** DTOs of the printed IEP (`IepPrintMessages.cs` of the API). */

/** A week of the calendar. */
export interface IepWeek {
  /** From 1. */
  number: number;
  /** Its first school day in the branch. The end date is its last one. */
  startDate: string;
  endDate: string;
  /** How many of its days have school. */
  schoolDays: number;
  /** The names of the days off in it. */
  daysOff: { nameAr: string; nameEn: string }[];
  /** False for a week after the last day of the IEP, which fills the calendar up to 20 weeks. */
  isInIep: boolean;
}

/** The weeks in which something is worked on. Both are null when no week of the calendar has it. */
export interface IepWeekRow {
  id: string;
  name: IepText;
  firstWeek: number | null;
  lastWeek: number | null;
}

export interface IepSessionServiceRow extends IepWeekRow {
  /** For each week of the calendar, in their order: how many of its sessions have a day in it. */
  sessions: number[];
}

/** The Ministry's calendar of weeks 1 to 20. That of a longer IEP goes on after week 20. */
export interface IepCalendar {
  weeks: IepWeek[];
  /** The IEP is longer than the calendar can be. */
  isCut: boolean;
  objectives: IepWeekRow[];
  sessionServices: IepSessionServiceRow[];
  supportServices: IepWeekRow[];
}

export interface IepPrint {
  /** The day in the branch of the student. */
  printedOn: string;
  printedBy: IepPerson;
  /** Without medications, Pending objectives, suggestions and reviews. Nothing can be changed from it. */
  iep: Iep;
  /** Null when the IEP was never activated: it has no dates. */
  calendar: IepCalendar | null;
}

export interface IepPrinting {
  printedBy: IepPerson;
  printedAt: string;
}
