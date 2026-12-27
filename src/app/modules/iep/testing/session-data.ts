import { Iep, IepStudent, Page } from '../data-access/models';
import {
  IepServiceSessions,
  IepSession,
  IepSessionWeek,
  MyStudentSessions,
} from '../data-access/session-models';
import { activated, draft, mona, speech } from './iep-data';

/** Speech therapy with 24 sessions, on an Active IEP from 12 March to 25 June 2026 with 7 days of grace. */
export const withSessions: Iep = {
  ...activated,
  services: {
    ...activated.services,
    sessionServices: [{ ...speech, totalSessions: 24 }],
  },
};

export const session = (number: number, extra: Partial<IepSession> = {}): IepSession => ({
  id: `x${number}`,
  sessionServiceId: speech.id,
  service: speech.service,
  number,
  total: 24,
  provider: mona,
  minutes: 45,
  plannedDate: null,
  status: 'Planned',
  priority: 'Normal',
  isMine: false,
  version: number,
  ...extra,
});

export const counts: IepServiceSessions = {
  id: speech.id,
  service: speech.service,
  provider: mona,
  total: 24,
  sessions: 24,
  withDay: 1,
  withoutDay: 23,
  hasEnded: false,
  canAddSession: true,
};

const day = (date: string, sessions: IepSession[] = []) => ({
  date,
  isSchoolDay: true,
  dayOffName: null,
  sessions,
});

/** From Sunday 5 April 2026, with session 1 on Monday and a day off on Wednesday, as a Supervisor gets it. */
export const week: IepSessionWeek = {
  startDate: '2026-04-05',
  endDate: '2026-04-09',
  days: [
    day('2026-04-05'),
    day('2026-04-06', [session(1, { plannedDate: '2026-04-06' })]),
    day('2026-04-07'),
    { ...day('2026-04-08'), dayOffName: 'Founding day' },
    day('2026-04-09'),
  ],
  services: [counts],
  canSetDays: true,
};

/** The week that begins on this Sunday, without a session. */
export const emptyWeek = (startDate: string): IepSessionWeek => {
  const days = Array.from({ length: 5 }, (_, i) => {
    const date = new Date(`${startDate}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + i);
    return day(date.toISOString().slice(0, 10));
  });
  return { ...week, startDate, endDate: days[4].date, days };
};

export const pageOf = <T>(items: T[], totalCount = items.length): Page<T> => ({
  items,
  page: 1,
  pageSize: 20,
  totalCount,
});

const student: IepStudent = draft.student;
/** One session comes, and one was planned for a day that has passed. */
export const mine: MyStudentSessions = {
  student,
  iepId: 'i1',
  sessions: 24,
  withoutDay: 20,
  withDay: 4,
  next: [
    session(3, { plannedDate: '2026-04-09', isMine: true }),
    session(2, { plannedDate: '2026-04-01', isMine: true }),
  ],
};
