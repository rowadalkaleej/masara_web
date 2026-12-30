import { DateFormat } from '@core';

/** What a day looks like in the format of the school, for a message that asks for one. */
export const EXAMPLE_DAY = '2026-12-31';

/** A day like `2026-03-01` in the format of the school. It is no moment, so no time zone moves it. */
export function writeDay(day: string, format: DateFormat): string {
  const [year, month, date] = day.split('-');
  return format.replace('yyyy', year).replace('MM', month).replace('dd', date);
}

/** Whether the text is a day of the calendar in the form `yyyy-MM-dd`. */
export function isDay(text: string): boolean {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

/**
 * The day that somebody typed, as `yyyy-MM-dd`, or null when it is none. Its parts stand in the order of the school's format, with any
 * of the usual signs between them or, in full, with none. A text that starts with the year is read in every format. The year needs
 * its four digits.
 */
export function readDay(typed: string, format: DateFormat): string | null {
  const text = typed.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  const order = format.split(/[^a-zA-Z]/);
  let parts = text.split(/\s*[/.\-\s]\s*/);
  if (parts.length === 1 && /^\d{8}$/.test(text)) {
    let at = 0;
    parts = order.map((part) => text.slice(at, (at += part.length)));
  }
  if (parts.length !== 3) return null;
  const names = /^\d{4}$/.test(parts[0]) ? ['yyyy', 'MM', 'dd'] : order;
  const part = (name: string) => parts[names.indexOf(name)];
  if (!/^\d{4}$/.test(part('yyyy'))) return null;
  if (![part('MM'), part('dd')].every((p) => /^\d{1,2}$/.test(p))) return null;
  const day = [part('yyyy'), part('MM').padStart(2, '0'), part('dd').padStart(2, '0')].join('-');
  return isDay(day) ? day : null;
}
