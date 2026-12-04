import { ApiError } from '@core';
import { defaultYearAndTerm } from '../feature-assignments/assignments';
import { GradeSubjectTermItem } from '../data-access/models';
import { teacherErrorKey } from './teachers';

const error = (code: string, status = 409) => ({ code, status }) as ApiError;

describe('teacherErrorKey', () => {
  it('maps account errors from Identity into the Education scope', () => {
    expect(teacherErrorKey(error('identity.users.email_taken'))).toBe(
      'education.teachers.identityErrors.email_taken',
    );
    expect(teacherErrorKey(error('identity.delegation.exceeds_scope', 403))).toBe(
      'education.teachers.identityErrors.exceeds_scope',
    );
  });

  it('keeps Education errors as they are', () => {
    expect(teacherErrorKey(error('education.teaching.lead_taken'))).toBe(
      'education.errors.teaching.lead_taken',
    );
  });
});

describe('defaultYearAndTerm', () => {
  const term = (id: string, year: string, isCurrent: boolean) =>
    ({ id, academicYearId: year, isCurrent }) as GradeSubjectTermItem;

  it('picks the current term and its year', () => {
    expect(defaultYearAndTerm([term('t1', 'y1', false), term('t2', 'y2', true)])).toEqual({
      yearId: 'y2',
      termId: 't2',
    });
  });

  it('falls back to the first term, or nothing', () => {
    expect(defaultYearAndTerm([term('t1', 'y1', false)])).toEqual({ yearId: 'y1', termId: 't1' });
    expect(defaultYearAndTerm([])).toEqual({ yearId: null, termId: null });
  });
});
