import { SP } from '../data-access/permissions';
import { UNAVAILABLE, openPart } from '../testing';
import { FileEnrolment } from './file-tabs';

describe('the enrolments of a student', () => {
  async function open() {
    const part = await openPart(FileEnrolment, [SP.enrolmentsManage, SP.transfer], () => ({
      student: { id: 's1' },
    }));
    return { ...part, enrolments: () => part.http.expectOne('/api/v1/students/s1/enrolments') };
  }

  it('says that they load, and says "none" and offers to enrol only once it is known', async () => {
    const { el, enrolments, settle } = await open();
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    expect(el.textContent).not.toContain('students.enrolment.none');
    expect(el.textContent).not.toContain('students.enrolment.actions.enrol');
    enrolments().flush([]);
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.textContent).toContain('students.enrolment.none');
    expect(el.textContent).toContain('students.enrolment.actions.enrol');
  });

  it('says that they could not be read, offers nothing, and tries again', async () => {
    const { el, enrolments, settle } = await open();
    enrolments().flush(null, UNAVAILABLE);
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.textContent).not.toContain('students.enrolment.none');
    expect(el.textContent).not.toContain('students.enrolment.actions.enrol');
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    enrolments().flush([]);
    await settle();
    expect(el.textContent).toContain('students.enrolment.none');
  });

  it.each([
    { statuses: ['Completed'], offered: ['enrol'] },
    { statuses: ['Enrolled', 'Completed'], offered: ['move', 'withdraw', 'transfer'] },
  ])('offers $offered for $statuses', async ({ statuses, offered }) => {
    const { el, enrolments, settle } = await open();
    enrolments().flush(statuses.map((status, i) => ({ id: `e${i}`, status })));
    await settle();
    const buttons = [...el.querySelectorAll('button')];
    expect(buttons.map((b) => /actions\.(\w+)/.exec(b.textContent)?.[1])).toEqual(offered);
  });
});
