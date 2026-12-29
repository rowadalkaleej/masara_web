import { Injectable, effect, inject, untracked } from '@angular/core';
import { DateAdapter, MatDateFormats } from '@angular/material/core';
import { MatDatepickerIntl } from '@angular/material/datepicker';
import { EffectiveSettingsService, LanguageService, WeekStartDay } from '@core';
import { TranslocoService } from '@jsverse/transloco';
import { todayIn } from '../../pipes/app-date';
import { translationChanges } from '../../i18n/translation-changes';
import { isDay, readDay, writeDay } from './typed-day';

type Form = 'day' | 'month' | 'monthAndYear' | 'dayInWords';

const FORMS: Record<Exclude<Form, 'day'>, Intl.DateTimeFormatOptions> = {
  month: { month: 'short' },
  monthAndYear: { month: 'long', year: 'numeric' },
  dayInWords: { day: 'numeric', month: 'long', year: 'numeric' },
};

/** Where Material asks for a format, it gets one of the forms that `SchoolDateAdapter` knows. */
export const SCHOOL_DATE_FORMATS: MatDateFormats = {
  parse: { dateInput: 'day' satisfies Form },
  display: {
    dateInput: 'day' satisfies Form,
    monthLabel: 'month' satisfies Form,
    monthYearLabel: 'monthAndYear' satisfies Form,
    dateA11yLabel: 'dayInWords' satisfies Form,
    monthYearA11yLabel: 'monthAndYear' satisfies Form,
  },
};

const FIRST_DAY: Record<WeekStartDay, number> = { sunday: 0, monday: 1, saturday: 6 };
const range = (length: number) => Array.from({ length }, (_, i) => i);
const utc = (day: string) => new Date(`${day}T00:00:00Z`);

/**
 * Material's calendar over days that are texts like `2026-03-01`, as the forms and the API have them: Gregorian, in the language of
 * the reader and in Western digits, with the format, the first day of the week and the today of the school.
 */
@Injectable({ providedIn: 'root' })
export class SchoolDateAdapter extends DateAdapter<string> {
  private readonly settings = inject(EffectiveSettingsService);
  private readonly language = inject(LanguageService);

  constructor() {
    super();
    effect(() => {
      this.settings.dateFormat();
      this.language.code();
      untracked(() => this._localeChanges.next());
    });
  }

  private inWords(date: Date, form: Intl.DateTimeFormatOptions): string {
    const locale = this.language.code() === 'ar' ? 'ar' : 'en-GB';
    return new Intl.DateTimeFormat(`${locale}-u-ca-gregory-nu-latn`, {
      ...form,
      timeZone: 'UTC',
    }).format(date);
  }

  getYear = (day: string) => Number(day.slice(0, 4));
  getMonth = (day: string) => Number(day.slice(5, 7)) - 1;
  getDate = (day: string) => Number(day.slice(8, 10));
  getDayOfWeek = (day: string) => utc(day).getUTCDay();
  getYearName = (day: string) => day.slice(0, 4);
  getDateNames = () => range(31).map((i) => String(i + 1));
  getFirstDayOfWeek = () => FIRST_DAY[this.settings.weekStart()];

  getMonthNames(month: 'long' | 'short' | 'narrow'): string[] {
    return range(12).map((i) => this.inWords(new Date(Date.UTC(2026, i, 1)), { month }));
  }

  getDayOfWeekNames(weekday: 'long' | 'short' | 'narrow'): string[] {
    // 1 March 2026 is a Sunday.
    return range(7).map((i) => this.inWords(new Date(Date.UTC(2026, 2, 1 + i)), { weekday }));
  }

  getNumDaysInMonth(day: string): number {
    return new Date(Date.UTC(this.getYear(day), this.getMonth(day) + 1, 0)).getUTCDate();
  }

  createDate(year: number, month: number, date: number): string {
    return new Date(Date.UTC(year, month, date)).toISOString().slice(0, 10);
  }

  addCalendarYears(day: string, years: number): string {
    return this.addCalendarMonths(day, years * 12);
  }

  /** The last day of a shorter month stands for one that it does not have. */
  addCalendarMonths(day: string, months: number): string {
    const first = this.createDate(this.getYear(day), this.getMonth(day) + months, 1);
    const date = Math.min(this.getDate(day), this.getNumDaysInMonth(first));
    return this.createDate(this.getYear(first), this.getMonth(first), date);
  }

  addCalendarDays(day: string, days: number): string {
    return this.createDate(this.getYear(day), this.getMonth(day), this.getDate(day) + days);
  }

  clone = (day: string) => day;
  today = () => todayIn(this.settings.timeZone());
  toIso8601 = (day: string) => day;
  isDateInstance = (value: unknown) => typeof value === 'string';
  isValid = (day: string) => isDay(day);
  invalid = () => 'invalid';

  parse(typed: string): string | null {
    return typed.trim() ? (readDay(typed, this.settings.dateFormat()) ?? this.invalid()) : null;
  }

  format(day: string, form: Form): string {
    return form === 'day'
      ? writeDay(day, this.settings.dateFormat())
      : this.inWords(utc(day), FORMS[form]);
  }

  /** An empty text is no date, and not a wrong one. */
  override deserialize(value: string | null | undefined): string | null {
    return value ? super.deserialize(value) : null;
  }
}

/** The names of the calendar's buttons, from the `calendar.*` translations. */
@Injectable({ providedIn: 'root' })
export class SchoolDatepickerIntl extends MatDatepickerIntl {
  constructor() {
    super();
    const transloco = inject(TranslocoService);
    const translations = translationChanges();
    effect(() => {
      translations();
      const t = (key: string) => transloco.translate(`calendar.${key}`);
      this.calendarLabel = t('calendar');
      this.openCalendarLabel = t('open');
      this.closeCalendarLabel = t('close');
      this.prevMonthLabel = t('previousMonth');
      this.nextMonthLabel = t('nextMonth');
      this.prevYearLabel = t('previousYear');
      this.nextYearLabel = t('nextYear');
      this.prevMultiYearLabel = t('previousYears');
      this.nextMultiYearLabel = t('nextYears');
      this.switchToMonthViewLabel = t('chooseDay');
      this.switchToMultiYearViewLabel = t('chooseMonthAndYear');
      untracked(() => this.changes.next());
    });
  }

  override formatYearRangeLabel(start: string, end: string): string {
    return this.formatYearRange(start, end);
  }
}
