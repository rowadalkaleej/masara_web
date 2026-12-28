import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { listText } from '@shared';
import { IepStudent } from '../data-access/models';
import { isolated, studentName } from './iep-ui';

type Named = Pick<IepStudent, 'fullNameAr' | 'fullNameEn'>;

/** The names of these students as one text: "Omar and Reem". */
export function studentNames(students: readonly Named[], lang: string): string {
  const names = students.map((student) => studentName(student, lang));
  return names.length > 1 ? listText(names.map(isolated), lang) : (names[0] ?? '');
}

/** `{{ sessions | iepStudentNames }}`: whose sessions these are. */
@Pipe({ name: 'iepStudentNames', pure: false })
export class IepStudentNamesPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform(sessions: readonly { student: Named }[]): string {
    return studentNames(
      sessions.map(({ student }) => student),
      this.language.code(),
    );
  }
}

/** The mark of a session that is in a group: "Group with Omar and Reem". Call it in an injection context. */
export function groupMark(): (others: readonly Named[]) => string {
  const language = inject(LanguageService);
  const transloco = inject(TranslocoService);
  return (others) =>
    others.length
      ? transloco.translate('iep.group.with', { names: studentNames(others, language.code()) })
      : transloco.translate('iep.group.title');
}
