import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '@core';

/** The person's name in the active language: the English name when there is one in English. */
export function personName(lang: string, ar: string, en: string | null | undefined): string {
  return lang === 'en' && en ? en : ar;
}

/** Somebody with an account. Not everybody has an English name. */
export interface NamedPerson {
  fullName: string;
  fullNameEn?: string | null;
}

/** Who did something, named in the row of what they did: `createdByName` and `createdByNameEn` for `createdBy`. */
type NamedIn<P extends string> = Record<`${P}Name` | `${P}NameEn`, string | null>;

/**
 * `{{ appointment.appointedBy | personName }}`, or `{{ (row | personName: 'createdBy') ?? '—' }}` for a name that stands in the row itself
 * and can be missing. Follows the language.
 */
@Pipe({ name: 'personName', pure: false })
export class PersonNamePipe implements PipeTransform {
  private readonly language = inject(LanguageService);

  transform(person: NamedPerson): string;
  transform<P extends string>(row: NamedIn<P>, who: P): string | null;
  transform(value: object, who?: string): string | null {
    const names = value as Record<string, string | null | undefined>;
    const field = who === undefined ? 'fullName' : `${who}Name`;
    const name = names[field];
    return name ? personName(this.language.code(), name, names[`${field}En`]) : null;
  }
}
