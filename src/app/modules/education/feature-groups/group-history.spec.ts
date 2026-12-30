import { TestBed } from '@angular/core/testing';
import { NotificationService } from '@core';
import { openEducation, pageOf } from '../feature-teachers/testing';

const group = {
  ...{ id: 'g1', code: 'G1', nameAr: 'فصل أ', nameEn: 'Group A', status: 'Active', capacity: 20 },
  ...{ academicYearId: 'y1', programId: null, stageId: null, gradeId: null },
  ...{ warnings: [], domainIds: [] },
};
const HISTORY = '/api/v1/education/groups/g1/history';

/** The permissions are those of the active branch, which the group is in, as those of its Branch Manager. */
describe('the history of a group', () => {
  async function open() {
    const page = await openEducation(
      '/education/groups/g1',
      ['education.structure.view', 'education.groups.view', 'audit.view'],
      'en',
    );
    await page.answer(group, '/api/v1/education/branches/ruh/groups/g1');
    return { ...page, asked: await page.requestTo(HISTORY) };
  }

  it('is there for who may read it in the branch of the group', async () => {
    const { el, asked, tick } = await open();
    expect(asked.request.params.toString()).toBe('page=1&pageSize=10');
    asked.flush(
      pageOf({
        ...{ id: 'r1', timestamp: '2026-12-30T10:00:00Z', action: 'Update', entityName: 'Group' },
        ...{ userEmail: 'sara@school.test', changedColumns: ['Capacity'] },
        ...{ oldValues: { Capacity: 20 }, newValues: { Capacity: 25 } },
      }),
    );
    await tick();
    const row = el.querySelector('app-audit-table tbody tr')!.textContent;
    for (const text of ['sara@school.test', '20', '25']) expect(row).toContain(text);
  });

  it('leaves no trace when the API answers that there is no such group for this person', async () => {
    const { el, asked, tick } = await open();
    asked.flush({ code: 'education.groups.not_found' }, { status: 404, statusText: 'Not Found' });
    await tick();
    expect(el.querySelector('h1')!.textContent).toContain('Group A');
    expect(el.textContent).not.toContain('audit.history');
    expect(el.querySelector('app-audit-table, app-load-failed')).toBeNull();
    expect(TestBed.inject(NotificationService).notifications()).toEqual([]);
  });
});
