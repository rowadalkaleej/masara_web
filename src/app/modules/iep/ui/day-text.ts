import { Pipe, PipeTransform, inject } from '@angular/core';
import { EffectiveSettingsService, LanguageService } from '@core';

/**
 * What `appDate` has no form for: "Sunday 8 March", where the year is known, "Sunday" beside a whole date, or "8 Mar" under the name
 * of the day.
 */
export type DayForm = 'dayAndMonth' | 'dayOfWeek' | 'shortDay';

const FORMS: Record<DayForm, Intl.DateTimeFormatOptions> = {
  dayAndMonth: { weekday: 'long', day: 'numeric', month: 'long' },
  dayOfWeek: { weekday: 'long' },
  shortDay: { day: 'numeric', month: 'short' },
};

/** A day in words, in the language of the reader and the calendar of the school. Call it in an injection context. */
export function dayInWords(): (day: string, form: DayForm) => string {
  const language = inject(LanguageService);
  const settings = inject(EffectiveSettingsService);
  return (day, form) =>
    formatOf(language.code(), settings.calendar(), FORMS[form]).format(
      new Date(`${day}T00:00:00Z`),
    );
}

/** A month like `2030-01` in words. It is one of the Gregorian calendar, so in the Hijri one it can be two. Call it in an injection context. */
export function monthInWords(): (month: string) => string {
  const language = inject(LanguageService);
  const settings = inject(EffectiveSettingsService);
  return (month) => {
    const [year, number] = month.split('-').map(Number);
    return formatOf(language.code(), settings.calendar(), {
      month: 'long',
      year: 'numeric',
    }).formatRange(new Date(Date.UTC(year, number - 1, 1)), new Date(Date.UTC(year, number, 0)));
  };
}

function formatOf(language: string, calendar: string, form: Intl.DateTimeFormatOptions) {
  const locale = language === 'ar' ? 'ar-SA' : 'en-GB';
  const system = calendar === 'hijri' ? 'islamic-umalqura' : 'gregory';
  // It is a day and no moment, so no time zone moves it.
  return new Intl.DateTimeFormat(`${locale}-u-nu-latn-ca-${system}`, { ...form, timeZone: 'UTC' });
}

/** `{{ day.date | iepDay: 'dayAndMonth' }}` */
@Pipe({ name: 'iepDay', pure: false })
export class IepDayPipe implements PipeTransform {
  private readonly inWords = dayInWords();
  transform(day: string, form: DayForm): string {
    return this.inWords(day, form);
  }
}
