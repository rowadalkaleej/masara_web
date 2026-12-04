/** Education permission codes (requirements §4). */
export const P = {
  calendarView: 'education.calendar.view',
  calendarManage: 'education.calendar.manage',
  calendarManageBranch: 'education.calendar.manage_branch',
  structureView: 'education.structure.view',
  structureManage: 'education.structure.manage',
  offeringsView: 'education.offerings.view',
  offeringsManage: 'education.offerings.manage',
  facilitiesView: 'education.facilities.view',
  facilitiesManage: 'education.facilities.manage',
  groupsView: 'education.groups.view',
  groupsManage: 'education.groups.manage',
  teachersView: 'education.teachers.view',
  teachersManage: 'education.teachers.manage',
  assignmentsView: 'education.assignments.view',
  assignmentsViewAssigned: 'education.assignments.view_assigned',
  assignmentsManage: 'education.assignments.manage',
} as const;
