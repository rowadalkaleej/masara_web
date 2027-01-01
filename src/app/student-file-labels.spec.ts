import { inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { ifAllowed } from '@modules/students/data-access/answer';
import { SP } from '@modules/students/data-access/permissions';
import { StudentsApi } from '@modules/students/data-access/students.api';
import { FileFamily, FilePreviousSchools } from '@modules/students/feature-students/file-tabs';
import { openPart } from '@modules/students/testing';
import { Loaded } from '@shared';
import arabic from '../../public/i18n/students/ar.json';
import english from '../../public/i18n/students/en.json';

const guardian = {
  ...{ userId: 'g1', relation: 'Father', hasAccess: true, isAlive: true },
  parent: { fullName: 'خالد' },
};
const school = { id: 'p1', schoolName: 'مدرسة النور', year: '1445', average: 80 };

describe.each([
  ['Arabic', arabic],
  ['English', english],
])('the question whether to remove something from the file of a student, in %s', (_, students) => {
  const ask = async (el: HTMLElement, settle: () => Promise<unknown>) => {
    TestBed.inject(TranslocoService).setTranslation({ students }, 'en');
    await settle();
    el.querySelector<HTMLButtonElement>('button[aria-label^="common.remove"]')!.click();
    await settle();
    return document.querySelector('app-confirm-dialog h2')!.textContent;
  };

  it('names the guardian', async () => {
    const { el, http, settle } = await openPart(FileFamily, [SP.parentsManage], () => {
      const api = inject(StudentsApi);
      return { student: { id: 's1' }, relations: Loaded.now(() => ifAllowed(api.relations('s1'))) };
    });
    http.match((r) => r.url.endsWith('/parents')).forEach((r) => r.flush([guardian]));
    await settle();
    expect(await ask(el, settle)).toContain('خالد');
  });

  it('names the previous school', async () => {
    const { el, settle } = await openPart(FilePreviousSchools, [SP.studentsManage], () => ({
      student: { id: 's1', previousSchools: [school] },
      loading: false,
    }));
    expect(await ask(el, settle)).toContain('مدرسة النور');
  });
});
