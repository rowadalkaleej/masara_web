import { Pipe, PipeTransform } from '@angular/core';
import { PageAbove } from './page-header';

/**
 * The pages above one about a student, for `<app-page-header [above]>`: the students, this student's file, and then
 * those given. Whoever only teaches the student may have no file to open, so they get the students alone.
 */
export function studentAbove(
  id: string,
  name: string,
  then: readonly PageAbove[] = [],
): PageAbove[] {
  return [
    {
      labelKey: 'nav.students',
      link: '/students',
      anyOf: ['students.students.view', 'students.students.view_assigned'],
    },
    { label: name, link: ['/students', id], anyOf: ['students.students.view'] },
    ...then,
  ];
}

/** `studentAbove` in a template. */
@Pipe({ name: 'studentAbove' })
export class StudentAbovePipe implements PipeTransform {
  transform(id: string, name: string, then?: readonly PageAbove[]): PageAbove[] {
    return studentAbove(id, name, then);
  }
}
