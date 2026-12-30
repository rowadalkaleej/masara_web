import { openEducation } from './testing';

const EDUCATION = '/api/v1/education';
const reading = { id: 's1', code: 's1', nameAr: 'القراءة', nameEn: 'Reading', isActive: true };
const teacher = {
  ...{ userId: 't1', fullName: 'Mona', fullNameEn: null, email: 'mona@school.test' },
  ...{ employeeCode: null, isActive: true, primarySubjectId: 's1' },
  ...{ subjects: [reading], grades: [], specializations: [] },
  // The reader works in Riyadh and Jeddah.
  branchIds: ['ruh', 'dmm'],
};

describe('the page of a teacher', () => {
  async function open() {
    const page = await openEducation(
      '/education/teachers/t1',
      ['education.structure.view', 'education.teachers.view', 'education.teachers.manage'],
      'en',
    );
    (await page.requestTo(`${EDUCATION}/branches/ruh/teachers/t1`)).flush(teacher);
    await page.tick();
    return page;
  }

  it('says that a branch in which the reader does not work cannot be named here', async () => {
    const { el } = await open();
    const branches = [...el.querySelectorAll('dt')].find((dt) =>
      dt.textContent.includes('education.teachers.branches'),
    )!.nextElementSibling!;
    expect([...branches.children].map((b) => b.textContent.trim())).toEqual([
      'Riyadh',
      'audit.nameUnavailable',
    ]);
  });

  it('says when the subjects to choose the main one from could not be named', async () => {
    const { el, http, tick } = await open();
    const primary = () => el.querySelector('#spec-primary')!.textContent.trim();
    [...el.querySelectorAll('button')]
      .find((b) => b.textContent.includes('education.teachers.editSpecialization'))!
      .click();
    await tick();
    expect(primary()).toBe('…');

    // The fields of the subjects and the grades look up their own names, by id.
    http
      .expectOne((r) => r.url === `${EDUCATION}/subjects/lookup` && r.params.get('limit') === '500')
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await tick();
    expect(primary()).toBe('audit.nameUnavailable');
  });
});
