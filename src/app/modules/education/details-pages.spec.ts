import { openEducation } from './feature-teachers/testing';

const RUH = '/api/v1/education/branches/ruh';
const teacher = {
  userId: 'x1',
  fullName: 'منى',
  fullNameEn: null,
  email: 'mona@school.test',
  isActive: true,
  branchIds: [],
  subjects: [],
  grades: [],
  specializations: [],
};
const group = {
  id: 'x1',
  code: 'G1',
  nameAr: 'فصل أ',
  nameEn: 'Group A',
  status: 'Active',
  warnings: [],
  domainIds: [],
  capacity: 20,
};
const year = {
  id: 'x1',
  nameAr: 'عام 1448',
  nameEn: 'Year 1448',
  startDate: '2026-08-30',
  endDate: '2027-06-24',
  status: 'Active',
  terms: [],
};

describe('a details page of Education', () => {
  for (const [path, address, body, title] of [
    ['teachers', `${RUH}/teachers/x1`, teacher, 'منى'],
    ['groups', `${RUH}/groups/x1`, group, 'فصل أ'],
    ['academic-years', '/api/v1/education/academic-years/x1', year, 'عام 1448'],
  ] as const) {
    it(`says that it loads, and tries again after a failure: ${path}`, async () => {
      const page = await openEducation(`/education/${path}/x1`, [
        'education.structure.view',
        'education.teachers.view',
        'education.groups.view',
        'education.calendar.view',
      ]);
      const loads = () => page.el.querySelector('app-skeleton [role=status]');
      const request = await page.requestTo(address);
      expect(loads()?.textContent).toBe('common.loading');

      request.flush(null, { status: 500, statusText: 'Failed' });
      await page.tick();
      expect(page.el.querySelector('[role=alert]')?.textContent).toBe('common.loadFailed');
      expect(loads()).toBeNull();

      [...page.el.querySelectorAll('button')]
        .find((b) => b.textContent.trim() === 'common.retry')!
        .click();
      const again = await page.requestTo(address);
      expect(loads()).not.toBeNull();
      again.flush(body);
      await page.tick();
      expect(page.el.querySelector('h1')?.textContent.trim()).toBe(title);
      expect(loads()).toBeNull();
      expect(page.el.querySelector('[role=alert]')).toBeNull();
    });
  }
});
