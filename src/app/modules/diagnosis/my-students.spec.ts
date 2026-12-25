import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { MyStudent, Page } from './data-access/models';
import { DIAGNOSIS_NAV_ITEMS } from './diagnosis.navigation';
import { branchWith, openDiagnosis } from './testing/open-diagnosis';

const MINE = '/api/v1/diagnosis/care-team/my-students';

const mine: Page<MyStudent> = {
  items: [
    {
      student: {
        id: 's1',
        studentNumber: 'RA-1',
        fullNameAr: 'طالب',
        fullNameEn: 'Student',
        status: 'Active',
        branchId: 'b1',
      },
      addedAt: '2026-03-05T08:00:00Z',
    },
  ],
  page: 1,
  pageSize: 20,
  totalCount: 41,
};

describe('"My students" of a care team member', () => {
  const menu = (el: HTMLElement) =>
    [...el.querySelectorAll('#module-nav a')].map((a) => a.getAttribute('href'));

  it.each(['teacher', 'specialist'])(
    'lists the students whose care team a %s is on, each opening the diagnosis page',
    async (role) => {
      const { http, el, render } = await openDiagnosis('/diagnosis/my-students', [
        branchWith('b1', role),
      ]);
      expect(menu(el)).toEqual(['/diagnosis/my-students']);
      const request = http.expectOne((r) => r.url === MINE);
      expect(request.request.params.toString()).toBe('page=1&pageSize=20');
      request.flush(mine);
      await render();
      expect(el.querySelector('td a')!.getAttribute('href')).toBe('/diagnosis/students/s1');
      expect(el.querySelector('td a')!.textContent).toContain('طالب');
      expect(el.querySelector('tbody')!.textContent).toContain('RA-1');
      expect(el.querySelector('tbody')!.textContent).toContain('05/03/2026');
    },
  );

  it('opens the page of the list that its address names', async () => {
    const { http } = await openDiagnosis('/diagnosis/my-students?page=3&pageSize=10');
    const request = http.expectOne((r) => r.url === MINE);
    expect(request.request.params.toString()).toBe('page=3&pageSize=10');
  });

  it('is not in the menu of other staff', async () => {
    const { http, el, render } = await openDiagnosis('/diagnosis/my-students', [
      branchWith('b1', 'branch_manager'),
    ]);
    expect(menu(el)).toEqual([]);
    http.expectOne((r) => r.url === MINE).flush({ ...mine, items: [], totalCount: 0 });
    await render();
    expect(el.textContent).toContain('diagnosis.myStudents.empty');
  });

  it('says when it could not be loaded, and does not look empty', async () => {
    const { http, el, render } = await openDiagnosis('/diagnosis/my-students');
    http.expectOne((r) => r.url === MINE).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    expect(el.querySelector('[role=alert]')!.textContent).toContain('common.loadFailed');
    expect(el.textContent).not.toContain('diagnosis.myStudents.empty');
  });

  it('is where the module starts for a teacher who may not send referrals', async () => {
    const { http } = await openDiagnosis('/diagnosis', [branchWith('b1', 'teacher')], {
      isHeadSupervisor: false,
      supervisorBranches: [],
    });
    expect(TestBed.inject(Router).url).toBe('/diagnosis/my-students');
    http.expectOne((r) => r.url === MINE);
  });

  it('puts Diagnosis in the main menu of teachers and specialists', () => {
    expect(DIAGNOSIS_NAV_ITEMS[0].roles).toEqual(['teacher', 'specialist']);
  });
});
