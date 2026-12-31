import { expectFocusOn } from '@shared/testing';
import { openEducation } from '../feature-teachers/testing';

const group = {
  ...{ id: 'g1', code: 'G1', nameAr: 'فصل أ', nameEn: 'Group A', capacity: 20 },
  ...{ academicYearId: 'y1', programId: null, stageId: null, gradeId: null },
  ...{ warnings: [], domainIds: [] },
};
const GROUP = '/api/v1/education/branches/ruh/groups/g1';

describe('the status of a group', () => {
  it('leaves the focus on what can be done next, and on the title once it is closed', async () => {
    const { el, answer, tick, requestTo } = await openEducation(
      '/education/groups/g1',
      ['education.structure.view', 'education.groups.view', 'education.groups.manage'],
      'en',
    );
    await answer({ ...group, status: 'Planned' }, GROUP);
    const press = async (key: string, status: string) => {
      const button = [...el.querySelectorAll('button')].find((b) => b.textContent.includes(key))!;
      button.focus();
      button.click();
      await tick();
      const question = () => document.querySelector('mat-dialog-container');
      question()!.querySelector<HTMLElement>('button[matButton="filled"]')!.click();
      await vi.waitFor(() => expect(question()).toBeNull());
      (await requestTo(`${GROUP}/status`, 'POST')).flush({ ...group, status });
      await tick();
      await answer({ ...group, status }, GROUP);
    };
    await press('education.groups.activate', 'Active');
    expectFocusOn('education.groups.close');
    await press('education.groups.close', 'Closed');
    expect(expectFocusOn('Group A').tagName).toBe('H1');
  });
});
