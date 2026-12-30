import { inject } from '@angular/core';
import { Loaded } from '@shared';
import { ifAllowed } from '../data-access/answer';
import { StudentsApi } from '../data-access/students.api';
import { UNAVAILABLE, openPart } from '../testing';
import { FileRelations } from './file-tabs';

const guardian = {
  userId: 'g1',
  relation: 'Uncle',
  kinshipDegree: 3,
  hasAccess: true,
  parent: { fullName: 'خالد' },
};
const relations = {
  guardians: [guardian],
  family: null,
  siblings: [],
};

describe('the relations of a student', () => {
  async function open() {
    const part = await openPart(FileRelations, [], () => {
      const api = inject(StudentsApi);
      return { student: { id: 's1' }, relations: Loaded.now(() => ifAllowed(api.relations('s1'))) };
    });
    return { ...part, answer: () => part.http.expectOne('/api/v1/students/s1/relations') };
  }

  it('says that they load, and says "none" only once it is known', async () => {
    const { el, answer, settle } = await open();
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    expect(el.textContent).not.toContain('students.siblings.none');
    answer().flush(relations);
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.textContent).toContain('students.siblings.none');
  });

  it('says that they could not be read, and tries again', async () => {
    const { el, answer, settle } = await open();
    answer().flush(null, UNAVAILABLE);
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.textContent).not.toContain('students.siblings.none');
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    answer().flush(relations);
    await settle();
    expect(el.textContent).toContain('خالد');
  });

  it('says who has access only once it is known whether the student is suspended', async () => {
    const { el, answer, show } = await open();
    answer().flush(relations);
    await show({ isSuspended: null });
    const table = () => el.querySelector('app-data-table')!.textContent;
    expect(table()).toContain('خالد');
    expect(table()).not.toMatch(/students\.yes|noAccessWhileSuspended/);
    await show({ isSuspended: false });
    expect(table()).toContain('students.yes');
    await show({ isSuspended: true });
    expect(table()).toContain('students.guardians.noAccessWhileSuspended');
  });
});
