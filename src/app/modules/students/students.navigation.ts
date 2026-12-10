import { NavItem } from '@core';

/** Menu entries this module contributes to the shell (students plan, frontend.md "Navigation"). */
export const STUDENTS_NAV_ITEMS: NavItem[] = [
  {
    labelKey: 'nav.students',
    route: '/students',
    icon: 'backpack',
    anyOf: ['students.students.view', 'students.students.view_assigned'],
  },
  {
    labelKey: 'nav.scores',
    route: '/students/scores',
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
    icon: 'family_restroom',
    permissions: ['students.my_children.view'],
  },
  {
    labelKey: 'nav.myContact',
    route: '/my-children/contact',
    icon: 'contact_phone',
    permissions: ['identity.my_contact.update'],
  },
];
