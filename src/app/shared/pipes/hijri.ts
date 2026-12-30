import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '@core';

/** The Umm al-Qura Hijri date of a Gregorian ISO date (`yyyy-MM-dd`), in the given language and in Western digits. */
export function hijriDate(iso: string | null | undefined, lang: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '';
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  try {
    return new Intl.DateTimeFormat(
      `${lang === 'ar' ? 'ar-SA' : 'en'}-u-ca-islamic-umalqura-nu-latn`,
      { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' },
    ).format(date);
  } catch {
    return '';
  }
}

/** `{{ student.dateOfBirth | hijri }}`: the Hijri date next to a Gregorian one. Follows the language. */
@Pipe({ name: 'hijri', pure: false })
export class HijriPipe implements PipeTransform {
  private readonly language = inject(LanguageService);
  transform(value: string | null | undefined): string {
    return hijriDate(value, this.language.code());
  }
}
