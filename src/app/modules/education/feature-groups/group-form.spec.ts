import { openEducation } from '../feature-teachers/testing';

const group = {
  ...{ id: 'g1', code: 'A1', nameAr: 'أ', nameEn: 'Group A', version: 3, warnings: [] },
  ...{ academicYearId: 'y1', programId: null, stageId: null, gradeId: null, domainIds: [] },
  ...{ status: 'Active', capacity: 20, ageMinMonths: null, ageMaxMonths: null },
};

describe('the form that changes a group', () => {
  it('is not there, empty, when a branch is chosen: the group is read first', async () => {
    const page = await openEducation(
      '/education/groups/g1/edit',
      ['education.structure.view', 'education.groups.view', 'education.groups.manage'],
      'en',
      false,
    );
    const { el, context, tick } = page;
    expect(el.textContent).toContain('education.noBranch');
    expect(el.querySelector('form')).toBeNull();

    const roles: [] = [];
    context.replace({
      userId: 'me',
      branches: [
        { id: 'ruh', code: 'R', nameAr: 'الرياض', nameEn: 'Riyadh', isActive: true, roles },
      ],
      activeBranchId: 'ruh',
    });
    await tick();
    expect(el.querySelector('form')).toBeNull();
    await page.answer(group, '/api/v1/education/branches/ruh/groups/g1');
    expect(el.querySelector<HTMLInputElement>('#nameEn')!.value).toBe('Group A');
  });
});
