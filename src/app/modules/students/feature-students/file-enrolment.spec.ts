import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTheme } from '@core';
import { Subject } from 'rxjs';
import { EnrolmentItem, StudentDetails } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { StudentPermissions } from '../ui/student-permissions';
import { FileEnrolment } from './file-tabs';

describe('the enrolments of a student', () => {
  async function open() {
    const answers: Subject<EnrolmentItem[]>[] = [];
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTheme(),
        { provide: StudentPermissions, useValue: { has: () => true } },
        {
          provide: StudentsApi,
          useValue: {
            enrolments: () => {
              const answer = new Subject<EnrolmentItem[]>();
              answers.push(answer);
              return answer;
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(FileEnrolment);
    fixture.componentRef.setInput('student', { id: 's1' } as StudentDetails);
    await fixture.whenStable();
    return {
      el: fixture.nativeElement as HTMLElement,
      answers,
      settle: () => fixture.whenStable(),
    };
  }

  it('says that they load, and says "none" and offers to enrol only once it is known', async () => {
    const { el, answers, settle } = await open();
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    expect(el.textContent).not.toContain('students.enrolment.none');
    expect(el.textContent).not.toContain('students.enrolment.actions.enrol');
    answers[0].next([]);
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.textContent).toContain('students.enrolment.none');
    expect(el.textContent).toContain('students.enrolment.actions.enrol');
  });

  it('says that they could not be read, offers nothing, and tries again', async () => {
    const { el, answers, settle } = await open();
    answers[0].error({ status: 503, code: 'unexpected' });
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.textContent).not.toContain('students.enrolment.none');
    expect(el.textContent).not.toContain('students.enrolment.actions.enrol');
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    answers[1].next([]);
    await settle();
    expect(el.textContent).toContain('students.enrolment.none');
  });
});
