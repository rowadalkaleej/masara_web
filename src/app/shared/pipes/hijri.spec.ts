import { hijriDate } from './hijri';

describe('hijriDate', () => {
  it('shows the Umm al-Qura date of a Gregorian date, in Western digits', () => {
    // 1 March 2026 falls in Ramadan 1447 AH (Umm al-Qura).
    expect(hijriDate('2026-03-01', 'ar')).toMatch(/^12 رمضان 1447/);
    expect(hijriDate('2026-03-01', 'en')).toContain('1447');
    expect(hijriDate(null, 'ar')).toBe('');
  });
});
