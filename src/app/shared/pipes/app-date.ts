import { Pipe, PipeTransform, inject } from '@angular/core';
import { CalendarSystem, EffectiveSettingsService } from '@core';

/** `date` (default), `datetime` (hours and minutes), `datetime-seconds`, or `time` alone, where the day is known. */
export type AppDateMode = 'date' | 'datetime' | 'datetime-seconds' | 'time';

export interface AppDateSettings {
  timeZone: string;
  dateFormat: string;
  calendar: CalendarSystem;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(
  mode: AppDateMode,
  timeZone: string,
  calendar: CalendarSystem,
): Intl.DateTimeFormat {
  const key = `${mode}|${timeZone}|${calendar}`;
  let f = formatters.get(key);
  if (!f) {
    const withTime = mode !== 'date';
    // Latin digits in both languages, as everywhere else in the app's tables.
    f = new Intl.DateTimeFormat(
      `en-US-u-nu-latn-ca-${calendar === 'hijri' ? 'islamic-umalqura' : 'gregory'}`,
      {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: withTime ? '2-digit' : undefined,
        minute: withTime ? '2-digit' : undefined,
        second: mode === 'datetime-seconds' ? '2-digit' : undefined,
        hourCycle: 'h23',
      },
    );
    formatters.set(key, f);
  }
  return f;
}

/**
 * A date as the active scope is configured (BR-009…011): its time zone, its date format and its calendar.
 * Hijri dates use the browser's Umm al-Qura calendar (decision D3). An unknown time zone falls back to UTC.
 */
export function formatAppDate(
  value: string | number | Date | null | undefined,
  mode: AppDateMode,
  settings: AppDateSettings,
): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = formatter(mode, settings.timeZone, settings.calendar).formatToParts(date);
  } catch {
    parts = formatter(mode, 'UTC', settings.calendar).formatToParts(date);
  }
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  const day = settings.dateFormat
    .replace('yyyy', part('year'))
    .replace('MM', part('month'))
    .replace('dd', part('day'));
  if (mode === 'date') {
    return day;
  }
  const time = `${part('hour')}:${part('minute')}${mode === 'datetime-seconds' ? ':' + part('second') : ''}`;
  return mode === 'time' ? time : `${day} ${time}`;
}

/** Today as `yyyy-MM-dd` in the school's time zone, which can be a day away from the computer's. */
export function todayIn(timeZone: string): string {
  return formatAppDate(new Date(), 'date', {
    timeZone,
    dateFormat: 'yyyy-MM-dd',
    calendar: 'gregorian',
  });
}

/** The same as the pipe below, for a text that is put together in code. It reads the settings each time. Call it in an injection context. */
export function appDateText(): (value: string | null, mode?: AppDateMode) => string {
  const settings = inject(EffectiveSettingsService);
  return (value, mode = 'date') =>
    formatAppDate(value, mode, {
      timeZone: settings.timeZone(),
      dateFormat: settings.dateFormat(),
      calendar: settings.calendar(),
    });
}

/** `{{ value | appDate }}`, `{{ value | appDate: 'datetime' }}`. Follows setting changes at once. */
@Pipe({ name: 'appDate', pure: false })
export class AppDatePipe implements PipeTransform {
  private readonly settings = inject(EffectiveSettingsService);
  private lastKey = '';
  private lastResult = '—';

  transform(value: string | number | Date | null | undefined, mode: AppDateMode = 'date'): string {
    const s: AppDateSettings = {
      timeZone: this.settings.timeZone(),
      dateFormat: this.settings.dateFormat(),
      calendar: this.settings.calendar(),
    };
    const key = `${String(value)}|${mode}|${s.timeZone}|${s.dateFormat}|${s.calendar}`;
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.lastResult = formatAppDate(value, mode, s);
    }
    return this.lastResult;
  }
}
