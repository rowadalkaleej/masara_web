import { buttonIn } from '../feature-scheduling/testing';
import { VIEW, openEducation, pageOf } from './testing';

const TEACHERS = '/api/v1/education/branches/ruh/teachers';
const huda = {
  userId: 'u4',
  fullName: 'هدى سالم',
  fullNameEn: 'Huda Salem',
  email: 'huda@example.test',
  employeeCode: 'E-4',
  primarySubjectId: null,
  subjects: [],
  grades: [],
  runningAssignments: 2,
};

describe('the teachers of the active branch', () => {
  afterEach(() => localStorage.clear());

  it('can be tried again when they could not be loaded, and do not look empty', async () => {
    const { el, requestTo, answer, tick, rows } = await openEducation('/education/teachers', VIEW);
    (await requestTo(TEACHERS)).flush(null, { status: 503, statusText: 'Unavailable' });
    await tick();
    expect(el.textContent).not.toContain('education.teachers.empty');
    buttonIn(el, 'common.retry')!.click();
    await answer(pageOf(huda), TEACHERS);
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain('هدى سالم');
    expect(buttonIn(el, 'common.retry')).toBeUndefined();
  });

  it('say when there are none', async () => {
    const { el, answer } = await openEducation('/education/teachers', VIEW);
    await answer(pageOf(), TEACHERS);
    expect(el.textContent).toContain('education.teachers.empty');
  });

  it('say "—" for one without subjects and grades', async () => {
    const { answer, rows } = await openEducation('/education/teachers', VIEW);
    await answer(pageOf(huda), TEACHERS);
    const cell = (column: string) =>
      rows()[0].querySelector(`.mat-column-${column}`)!.textContent.trim();
    expect([cell('subjects'), cell('grades')]).toEqual(['—', '—']);
  });
});
