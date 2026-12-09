import { addressLine, hijriDate, personName, studentsErrorKey } from './student-ui';

describe('student ui helpers', () => {
  it('shows the Umm al-Qura date of a Gregorian date', () => {
    // 1 March 2026 falls in Ramadan 1447 AH (Umm al-Qura).
    const ar = hijriDate('2026-03-01', 'ar');
    expect(ar).toContain('رمضان');
    expect(hijriDate('2026-03-01', 'en')).toContain('1447');
    expect(hijriDate(null, 'ar')).toBe('');
  });

  it('picks the English name only in English and only when there is one', () => {
    expect(personName('en', 'سالم', 'Salem')).toBe('Salem');
    expect(personName('en', 'سالم', null)).toBe('سالم');
    expect(personName('ar', 'سالم', 'Salem')).toBe('سالم');
  });

  it('writes an address on one line', () => {
    expect(addressLine(null)).toBe('—');
    expect(
      addressLine({
        buildingNumber: '1234',
        street: null,
        district: 'حي',
        city: 'الرياض',
        postalCode: '12345',
        additionalNumber: null,
        shortCode: null,
        unitNumber: null,
      }),
    ).toBe('1234، حي، الرياض، 12345');
  });

  it('translates identity and notification codes in the Students scope', () => {
    expect(studentsErrorKey({ status: 400, code: 'identity.me.code_invalid' })).toBe(
      'students.errors.other.identity_me_code_invalid',
    );
    expect(studentsErrorKey({ status: 409, code: 'students.siblings.already' })).toBe(
      'students.errors.siblings.already',
    );
    expect(studentsErrorKey({ status: 403, code: 'common.forbidden' })).toBeNull();
  });
});
