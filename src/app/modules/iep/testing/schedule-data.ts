import {
  ScheduleDay,
  ScheduleEdit,
  ScheduleHeader,
  ScheduleItem,
  ScheduleService,
  ScheduleStudent,
  ScheduleTeacher,
  ScheduleWeek,
} from '../data-access/class-schedule-models';
import { IepEntry, IepPerson } from '../data-access/models';

/**
 * A week of a branch from Sunday 5 April 2026, in which today is Tuesday the 7th and Wednesday is a day off. Mona gives Speech therapy
 * and Rami gives Motor skills. Every name is made up.
 */

export const SUNDAY = '2026-04-05';
export const MONDAY = '2026-04-06';
export const TUESDAY = '2026-04-07';
export const WEDNESDAY = '2026-04-08';
export const THURSDAY = '2026-04-09';

export const mona: IepPerson = { id: 't-mona', fullName: 'منى', fullNameEn: 'Mona' };
export const rami: IepPerson = { id: 't-rami', fullName: 'رامي', fullNameEn: 'Rami' };
export const huda: IepPerson = { id: 't-huda', fullName: 'هدى', fullNameEn: 'Huda' };

const entry = (id: string, nameAr: string, nameEn: string): IepEntry => ({
  id,
  code: id.toUpperCase(),
  nameAr,
  nameEn,
});
export const speech = entry('c-speech', 'علاج النطق', 'Speech therapy');
export const motor = entry('c-motor', 'المهارات الحركية', 'Motor skills');

const given = (id: string, extra: Partial<ScheduleService> = {}): ScheduleService => ({
  id,
  service: speech,
  teacher: mona,
  substitute: null,
  minutes: 45,
  perWeek: 2,
  left: 0,
  hasNext: true,
  ...extra,
});

const student = (
  id: string,
  nameAr: string,
  nameEn: string,
  gradeId: string | null,
  services: ScheduleService[],
): ScheduleStudent => ({
  id,
  studentNumber: `RA-${id}`,
  fullNameAr: nameAr,
  fullNameEn: nameEn,
  gradeId,
  class: gradeId ? { ar: 'فصل', en: 'Class' } : null,
  programId: gradeId ? 'p-regular' : null,
  services,
});
/** Speech therapy is left once, and Motor skills only beyond this week. */
export const salem = student('salem', 'سالم', 'Salem', 'g1', [
  given('v-salem-speech', { left: 1 }),
  given('v-salem-motor', { service: motor, teacher: rami }),
]);
export const noura = student('noura', 'نورة', 'Noura', 'g1', [
  given('v-noura', { hasNext: false }),
]);
export const omar = student('omar', 'عمر', 'Omar', 'g2', [given('v-omar', { left: 2 })]);
export const ziad = student('ziad', 'زياد', 'Ziad', null, [given('v-ziad')]);

export const item = (
  sessionId: string,
  of: ScheduleStudent,
  day: string,
  extra: Partial<ScheduleItem> = {},
): ScheduleItem => ({
  sessionId,
  sessionServiceId: of.services[0].id,
  service: speech,
  studentId: of.id,
  number: 1,
  status: 'Planned',
  day,
  room: null,
  priority: 'Normal',
  position: 1,
  teacherId: mona.id,
  isSubstitute: false,
  minutes: 45,
  isDraft: true,
  canChange: true,
  canRemove: true,
  problem: null,
  isGroupService: false,
  groupId: null,
  version: 10,
  ...extra,
});

const day = (date: string, extra: Partial<ScheduleDay> = {}): ScheduleDay => ({
  date,
  isSchoolDay: true,
  dayOffNameAr: null,
  dayOffNameEn: null,
  isPast: date < TUESDAY,
  ...extra,
});
export const DAYS = [
  day(SUNDAY),
  day(MONDAY),
  day(TUESDAY),
  day(WEDNESDAY, { dayOffNameAr: 'يوم التأسيس', dayOffNameEn: 'Founding day' }),
  day(THURSDAY),
];

export const header: ScheduleHeader = {
  startDate: SUNDAY,
  endDate: THURSDAY,
  today: TUESDAY,
  isOver: false,
  state: 'Draft',
  version: 5,
  approvedBy: null,
  approvedAt: null,
  schoolDayMinutes: 300,
  nextStep: 'ChooseDays',
};
export const approvedHeader: ScheduleHeader = {
  ...header,
  state: 'Approved',
  version: 6,
  approvedBy: huda,
  approvedAt: '2026-04-05T06:12:00Z',
};

export const teacher = (
  who: IepPerson,
  days: Record<string, Partial<ScheduleTeacher['days'][number]>>,
): ScheduleTeacher => ({
  ...who,
  days: DAYS.map(({ date }) => ({
    date,
    sessions: 0,
    minutes: 0,
    isAbsent: false,
    ...days[date],
  })),
});

export const week: ScheduleWeek = {
  schedule: header,
  days: DAYS,
  students: [salem, ziad, omar, noura],
  items: [
    item('x-omar-old', omar, MONDAY, { status: 'Complete', isDraft: false, canChange: false }),
    // Mona on Tuesday: one High, two Normal, one Low.
    item('x-omar', omar, TUESDAY, { number: 2, priority: 'High', position: 1 }),
    item('x-salem', salem, TUESDAY, {
      position: 2,
      room: { id: 'r1', name: 'Blue', isActive: true },
    }),
    item('x-noura', noura, TUESDAY, { position: 3 }),
    item('x-ziad', ziad, TUESDAY, { priority: 'Low', position: 4 }),
    // Its day was set from the IEP.
    item('x-motor', salem, TUESDAY, {
      sessionServiceId: 'v-salem-motor',
      service: motor,
      teacherId: rami.id,
      isDraft: false,
    }),
    item('x-problem', noura, THURSDAY, { number: 2, problem: 'iep.sessions.teacher_absent' }),
  ],
  teachers: [
    teacher(rami, { [TUESDAY]: { sessions: 1, minutes: 45 }, [THURSDAY]: { isAbsent: true } }),
    teacher(mona, {
      [MONDAY]: { sessions: 1, minutes: 45 },
      [TUESDAY]: { sessions: 4, minutes: 300 },
      [THURSDAY]: { sessions: 1, minutes: 45, isAbsent: true },
    }),
  ],
  grades: [
    { id: 'g2', nameAr: 'الصف الثاني', nameEn: 'Grade 2' },
    { id: 'g1', nameAr: 'الصف الأول', nameEn: 'Grade 1' },
  ],
  programs: [{ id: 'p-regular', nameAr: 'العام', nameEn: 'Regular' }],
  rooms: [
    { id: 'r1', name: 'Blue' },
    { id: 'r2', name: 'Red' },
  ],
};

export const itemOf = (sessionId: string): ScheduleItem =>
  week.items.find((i) => i.sessionId === sessionId)!;

/** The week once it is approved: everything in it is in force. */
export const approved: ScheduleWeek = {
  ...week,
  schedule: approvedHeader,
  items: week.items.map((i) => ({ ...i, isDraft: false, problem: null })),
};

export const edit = (extra: Partial<ScheduleEdit>): ScheduleEdit => ({
  schedule: { ...header, version: 6 },
  versionBefore: header.version,
  item: null,
  around: [],
  student: null,
  teachers: week.teachers,
  ...extra,
});
