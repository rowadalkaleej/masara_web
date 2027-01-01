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

/** The same for a sentence, where each name has to be one by itself (`app-sentence`), a single one too. */
export function sentenceNames(students: readonly Named[], lang: string): string {
  return students.length === 1
    ? isolated(studentName(students[0], lang))
    : studentNames(students, lang);
}

/** Words that belong to the next one, and words that belong to the one before them. */
const WITH_NEXT = new Set(
  'عبد أبو ابو أم ام آل بن ابن بنت abd abdul abdel abu abo umm um al el bin ibn bint'.split(' '),
);
const WITH_PREVIOUS = new Set('الدين الإسلام الاسلام eldin aldin eddin el-din al-din'.split(' '));

/** The first and the family name: "Omar Khaled Ali Hassan" is "Omar Hassan". */
function shortName(name: string): string {
  const parts: string[] = [];
  let isOpen = false;
  for (const word of name.split(/\s+/).filter(Boolean)) {
    if (parts.length && (isOpen || WITH_PREVIOUS.has(word.toLowerCase()))) {
      parts[parts.length - 1] += ` ${word}`;
    } else {
      parts.push(word);
    }
    isOpen = WITH_NEXT.has(word.toLowerCase());
  }
  return parts.length > 2 ? `${parts[0]} ${parts.at(-1)}` : name;
}

/** The names of students beside each other where there is little room: the short ones, and the full ones of those whose short one is the same. */
export function shortStudentNames(students: readonly Named[], lang: string): string[] {
  const full = students.map((student) => studentName(student, lang));
  const short = full.map(shortName);
  return short.map((name, i) =>
    short.filter((other) => other === name).length > 1 ? full[i] : name,
  );
}

/** `{{ sessions | iepStudentNames }}`: whose sessions these are. For an `app-sentence`, `iepStudentNames: 'sentence'`. */
@Pipe({ name: 'iepStudentNames', pure: false })
export class IepStudentNamesPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform(sessions: readonly { student: Named }[], place?: 'sentence'): string {
    const names = place ? sentenceNames : studentNames;
    return names(
      sessions.map(({ student }) => student),
      this.language.code(),
    );
  }
}

/** The mark of a session that is in a group: "Group with Omar and Reem". For an `app-sentence`, with `sentenceNames`. Call it in an injection context. */
export function groupMark(names = studentNames): (others: readonly Named[]) => string {
  const language = inject(LanguageService);
  const transloco = inject(TranslocoService);
  return (others) =>
    others.length
      ? transloco.translate('iep.group.with', { names: names(others, language.code()) })
      : transloco.translate('iep.group.title');
}
