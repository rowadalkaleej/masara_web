import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '@core';

/** `{{ item | localName }}`: `nameAr` in Arabic, `nameEn` otherwise. Impure so it follows a language switch. */
@Pipe({ name: 'localName', pure: false })
export class LocalNamePipe implements PipeTransform {
  private readonly language = inject(LanguageService);

  transform(value: { nameAr: string; nameEn: string } | null | undefined): string {
    if (!value) {
      return '';
    }
    return this.language.code() === 'ar' ? value.nameAr : value.nameEn;
  }
}

/** `{{ row | localPair: 'grade' }}`: `gradeNameAr` / `gradeNameEn` in the active language, or "—". */
@Pipe({ name: 'localPair', pure: false })
export class LocalPairPipe implements PipeTransform {
  private readonly language = inject(LanguageService);

  transform(value: object | null | undefined, prefix: string): string {
    if (!value) return '—';
    const v = value as Record<string, string | null | undefined>;
    const ar = v[`${prefix}NameAr`];
    const en = v[`${prefix}NameEn`];
    return (this.language.code() === 'ar' ? ar : en || ar) || '—';
  }
}

/** The same choice for code, given the two names. */
export function localName(language: string, nameAr: string, nameEn: string): string {
  return language === 'ar' ? nameAr : nameEn;
}

/** A text in this language, or in the other when it was written in that one only. */
export function localText(
  language: string,
  text: { ar?: string | null; en?: string | null } | null | undefined,
): string {
  const [first, second] = language === 'ar' ? [text?.ar, text?.en] : [text?.en, text?.ar];
  return first?.trim() || second?.trim() || '';
}
