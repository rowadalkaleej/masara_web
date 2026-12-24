/** Education permission codes (requirements §4). */
export const P = {
  calendarView: 'education.calendar.view',
  calendarManage: 'education.calendar.manage',
  structureView: 'education.structure.view',
  structureManage: 'education.structure.manage',
  groupsView: 'education.groups.view',
  groupsManage: 'education.groups.manage',
  teachersView: 'education.teachers.view',
  teachersManage: 'education.teachers.manage',
  assignmentsView: 'education.assignments.view',
  assignmentsViewAssigned: 'education.assignments.view_assigned',
  assignmentsManage: 'education.assignments.manage',
  branchCalendarManage: 'education.branch_calendar.manage',
  roomsManage: 'iep.rooms.manage',
  absencesManage: 'iep.absences.manage',
} as const;

/** Any of these opens the branch scheduling settings; each is needed for its own part only. */
export const SCHEDULING_PERMISSIONS = [
  P.branchCalendarManage,
  P.roomsManage,
  P.absencesManage,
] as const;
