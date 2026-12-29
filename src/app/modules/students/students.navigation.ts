import { NavItem } from '@core';

/** Menu entries this module contributes to the shell (students plan, frontend.md "Navigation"). */
export const STUDENTS_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.students',
    route: '/students',
    also: ['/iep/students', '/iep/ieps', '/iep/reports', '/iep/accommodations'],
    portal: 'staff',
    icon: 'backpack',
    anyOf: ['students.students.view', 'students.students.view_assigned'],
  },
  {
    labelKey: 'nav.scores',
    route: '/students/scores',
    also: ['/students/results'],
    portal: 'staff',
    icon: 'edit_note',
    anyOf: [
      'students.scores.view',
      'students.scores.enter',
      'students.scores.enter_assigned',
      'students.results.approve',
    ],
  },
  {
    labelKey: 'nav.myChildren',
    route: '/my-children',
    portal: 'guardian',
    icon: 'family_restroom',
    permissions: ['students.my_children.view'],
  },
  {
    labelKey: 'nav.myContact',
    route: '/my-children/contact',
    portal: 'guardian',
    icon: 'contact_phone',
    permissions: ['identity.my_contact.update'],
  },
];
