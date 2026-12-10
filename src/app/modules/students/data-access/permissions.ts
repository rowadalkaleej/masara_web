/** Students permission codes (students plan, backend.md "Permissions"). */
export const SP = {
  studentsView: 'students.students.view',
  studentsViewAssigned: 'students.students.view_assigned',
  studentsManage: 'students.students.manage',
  parentsManage: 'students.parents.manage',
  relationsView: 'students.relations.view',
  relationsManage: 'students.relations.manage',
  enrolmentsManage: 'students.enrolments.manage',
  transfer: 'students.transfer',
  scoresView: 'students.scores.view',
  scoresEnter: 'students.scores.enter',
  scoresEnterAssigned: 'students.scores.enter_assigned',
  resultsApprove: 'students.results.approve',
  idNumberChange: 'students.id_number.change',
  myChildrenView: 'students.my_children.view',
  myContactUpdate: 'identity.my_contact.update',
  auditView: 'audit.view',
} as const;
