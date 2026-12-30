import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTheme } from '@core';
import { Loaded } from '@shared';
import { Subject } from 'rxjs';
import { ifAllowed } from '../data-access/answer';
import { StudentDetails, StudentRelations } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { StudentPermissions } from '../ui/student-permissions';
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
} as unknown as StudentRelations;

describe('the relations of a student', () => {
  async function open() {
    const answers: Subject<StudentRelations>[] = [];
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideTheme(),
        { provide: StudentPermissions, useValue: { has: () => false } },
        { provide: StudentsApi, useValue: {} },
      ],
    });
    const fixture = TestBed.createComponent(FileRelations);
    const read = TestBed.runInInjectionContext(() =>
      Loaded.now(() => {
        const answer = new Subject<StudentRelations>();
        answers.push(answer);
        return ifAllowed(answer);
      }),
    );
    fixture.componentRef.setInput('relations', read);
    fixture.componentRef.setInput('student', { id: 's1' } as StudentDetails);
    await fixture.whenStable();
    return {
      el: fixture.nativeElement as HTMLElement,
      answers,
      settle: () => fixture.whenStable(),
      show: async (isSuspended: boolean | null) => {
        fixture.componentRef.setInput('isSuspended', isSuspended);
        await fixture.whenStable();
      },
    };
  }

  it('says that they load, and says "none" only once it is known', async () => {
    const { el, answers, settle } = await open();
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    expect(el.textContent).not.toContain('students.siblings.none');
    answers[0].next(relations);
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.textContent).toContain('students.siblings.none');
  });

  it('says that they could not be read, and tries again', async () => {
    const { el, answers, settle } = await open();
    answers[0].error({ status: 503, code: 'unexpected' });
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.textContent).not.toContain('students.siblings.none');
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    answers[1].next(relations);
    await settle();
    expect(el.textContent).toContain('خالد');
  });

  it('says who has access only once it is known whether the student is suspended', async () => {
    const { el, answers, show } = await open();
    answers[0].next(relations);
    await show(null);
    const table = () => el.querySelector('app-data-table')!.textContent;
    expect(table()).toContain('خالد');
    expect(table()).not.toMatch(/students\.yes|noAccessWhileSuspended/);
    await show(false);
    expect(table()).toContain('students.yes');
    await show(true);
    expect(table()).toContain('students.guardians.noAccessWhileSuspended');
  });
});
