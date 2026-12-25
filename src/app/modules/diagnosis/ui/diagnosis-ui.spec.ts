import { FormControl } from '@angular/forms';
import { CONSENT_FILE_MAX_BYTES } from '../data-access/models';
import {
  consentFileError,
  diagnosisErrorKey,
  displayName,
  medicalFileError,
  notAfter,
  referralQuery,
  requiredText,
  todayIn,
} from './diagnosis-ui';

describe('diagnosis ui helpers', () => {
  it('names students and staff in the active language', () => {
    const student = { fullNameAr: 'طالب', fullNameEn: 'Student' };
    const staff = { fullName: 'موظف', fullNameEn: null };
    expect(displayName('ar', student)).toBe('طالب');
    expect(displayName('en', student)).toBe('Student');
    expect(displayName('en', staff)).toBe('موظف');
    expect(displayName('en', null)).toBe('—');
  });

  it('gives every code of the module its own message, a refusal included', () => {
    expect(diagnosisErrorKey({ status: 404, code: 'diagnosis.referrals.not_found' })).toBe(
      'diagnosis.errors.referrals.not_found',
    );
    expect(diagnosisErrorKey({ status: 403, code: 'diagnosis.referrals.supervisor_only' })).toBe(
      'diagnosis.errors.referrals.supervisor_only',
    );
    // Told by the error interceptor already.
    expect(diagnosisErrorKey({ status: 403, code: 'common.forbidden' })).toBeNull();
    expect(diagnosisErrorKey({ status: 503, code: 'unexpected' })).toBeNull();
  });

  it('does not take blanks for a text', () => {
    expect(requiredText(new FormControl(' \n ', { nonNullable: true }))).toEqual({
      required: true,
    });
    expect(requiredText(new FormControl('text', { nonNullable: true }))).toBeNull();
  });

  it('takes a date up to today, as today is in the time zone of the school', () => {
    vi.useFakeTimers({ now: new Date('2026-01-01T22:00:00Z') });
    try {
      const check = notAfter(() => todayIn('Asia/Riyadh'));
      const date = (value: string) => new FormControl(value, { nonNullable: true });
      expect(check(date(''))).toBeNull();
      expect(check(date('2026-01-02'))).toBeNull();
      expect(check(date('2026-01-03'))).toEqual({ api: { code: 'diagnosis.errors.future_date' } });
    } finally {
      vi.useRealTimers();
    }
  });

  it('accepts a PDF, JPEG or PNG of up to 10 MB as the consent file', () => {
    const file = (name: string, type: string, size = 1) => ({ name, type, size });
    expect(consentFileError(file('a.pdf', 'application/pdf', CONSENT_FILE_MAX_BYTES))).toBeNull();
    expect(consentFileError(file('a.JPG', ''))).toBeNull();
    expect(consentFileError(file('a.docx', ''))).toBe('diagnosis.errors.consent.file_type');
    expect(consentFileError(file('a.pdf', 'image/gif'))).toBe('diagnosis.errors.consent.file_type');
    expect(consentFileError(file('a.png', 'image/png', CONSENT_FILE_MAX_BYTES + 1))).toBe(
      'diagnosis.errors.consent.file_too_large',
    );
  });

  it('goes by the extension of a medical file that has no type', () => {
    const file = (name: string) => ({ name, type: '', size: 1 });
    expect(medicalFileError(file('a.PDF'), 'Report')).toBeNull();
    expect(medicalFileError(file('a.xlsx'), 'AssessmentReport')).toBeNull();
    expect(medicalFileError(file('a.xlsx'), 'Report')).toBe(
      'diagnosis.errors.medical_files.excel_only_for_assessment_report',
    );
    expect(medicalFileError(file('a.xls'), 'AssessmentReport')).toBe(
      'diagnosis.errors.medical_files.file_type',
    );
  });

  it('starts a Supervisor at the Submitted referrals and a sender at all of theirs', () => {
    expect(referralQuery(false, {})).toEqual({
      state: 'Submitted',
      branchId: null,
      page: 1,
      pageSize: 20,
    });
    expect(referralQuery(true, {}).state).toBeNull();
    expect(referralQuery(false, { state: 'all' }).state).toBeNull();
    expect(referralQuery(true, { state: 'Declined' }).state).toBe('Declined');
  });

  it('keeps a hand-written URL within what the API takes', () => {
    expect(
      referralQuery(true, { state: 'Other', branchId: 'b1', page: '-2', pageSize: '500' }),
    ).toEqual({ state: null, branchId: null, page: 1, pageSize: 100 });
    expect(referralQuery(false, { branchId: 'b1', page: '3' })).toMatchObject({
      branchId: 'b1',
      page: 3,
    });
  });
});
