import { Pipe, PipeTransform, inject } from '@angular/core';
import { EffectiveSettingsService, LanguageService } from '@core';

/** How a day of the calendar is said: "Sunday 8 March", "8 March", "8 March 2026" or all of it. */
export type DayForm = 'weekday' | 'dayMonth' | 'date' | 'whole';

const FORMS: Record<DayForm, Intl.DateTimeFormatOptions> = {
  weekday: { weekday: 'long', day: 'numeric', month: 'long' },
  dayMonth: { day: 'numeric', month: 'long' },
  date: { day: 'numeric', month: 'long', year: 'numeric' },
  whole: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
};

/** This many days after a day like `2026-03-08`, or before it. */
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** A day in words, in the language of the reader and the calendar of the school. Call it in an injection context. */
export function dayInWords(): (day: string, form: DayForm) => string {
  const language = inject(LanguageService);
  const settings = inject(EffectiveSettingsService);
  return (day, form) => {
    const calendar = settings.calendar() === 'hijri' ? 'islamic-umalqura' : 'gregory';
    const locale = language.code() === 'ar' ? 'ar-SA' : 'en-GB';
    // It is a day and no moment, so no time zone moves it.
    return new Intl.DateTimeFormat(`${locale}-u-nu-latn-ca-${calendar}`, {
      ...FORMS[form],
      timeZone: 'UTC',
    }).format(new Date(`${day}T00:00:00Z`));
  };
}

/** `{{ day.date | iepDay: 'weekday' }}` */
@Pipe({ name: 'iepDay', pure: false })
export class IepDayPipe implements PipeTransform {
  private readonly inWords = dayInWords();
  transform(day: string, form: DayForm): string {
    return this.inWords(day, form);
  }
}
