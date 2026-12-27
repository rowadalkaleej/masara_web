import { formatAppDate } from './app-date';

describe('formatAppDate', () => {
  const utcNoon = '2026-11-20T12:30:45Z';

  it('uses the scope time zone and date format', () => {
    expect(
      formatAppDate(utcNoon, 'datetime', {
        timeZone: 'Asia/Riyadh',
        dateFormat: 'dd/MM/yyyy',
        calendar: 'gregorian',
      }),
    ).toBe('20/11/2026 15:30');
    expect(
      formatAppDate(utcNoon, 'datetime-seconds', {
        timeZone: 'UTC',
        dateFormat: 'yyyy-MM-dd',
        calendar: 'gregorian',
      }),
    ).toBe('2026-11-20 12:30:45');
    expect(
      formatAppDate(utcNoon, 'time', {
        timeZone: 'Asia/Riyadh',
        dateFormat: 'dd/MM/yyyy',
        calendar: 'gregorian',
      }),
    ).toBe('15:30');
  });

  it('crosses midnight with the time zone', () => {
    expect(
      formatAppDate('2026-11-20T22:00:00Z', 'date', {
        timeZone: 'Asia/Riyadh',
        dateFormat: 'MM/dd/yyyy',
        calendar: 'gregorian',
      }),
    ).toBe('11/21/2026');
  });

  it('shows Umm al-Qura dates for the Hijri calendar', () => {
    const hijri = formatAppDate(utcNoon, 'date', {
      timeZone: 'Asia/Riyadh',
      dateFormat: 'yyyy-MM-dd',
      calendar: 'hijri',
    });
    expect(hijri).toMatch(/^14\d\d-\d\d-\d\d$/);
  });

  it('shows a dash for nothing or an invalid date, and survives an unknown time zone', () => {
    const s = {
      timeZone: 'Mars/Olympus',
      dateFormat: 'yyyy-MM-dd',
      calendar: 'gregorian' as const,
    };
    expect(formatAppDate(null, 'date', s)).toBe('—');
    expect(formatAppDate('not a date', 'date', s)).toBe('—');
    expect(formatAppDate(utcNoon, 'date', s)).toBe('2026-11-20');
  });
});
