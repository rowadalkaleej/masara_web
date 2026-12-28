/** This many days after a day like `2026-03-08`, or before it. */
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The same day this many months before, or the last one of a month that is shorter. */
export function monthsBefore(day: string, months: number): string {
  const [year, month, date] = day.split('-').map(Number);
  const last = new Date(Date.UTC(year, month - months, 0)).getUTCDate();
  const before = new Date(Date.UTC(year, month - 1 - months, Math.min(date, last)));
  return before.toISOString().slice(0, 10);
}

/** A day that the API can be asked about, or null: an address is typed by people too. */
export function dayFrom(text: string | undefined): string | null {
  if (!text || !/^(20\d\d|2100)-\d\d-\d\d$/.test(text)) return null;
  return !Number.isNaN(Date.parse(text)) && addDays(text, 0) === text ? text : null;
}
