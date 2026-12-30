import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import { AuthService, BranchContextService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Subject, of } from 'rxjs';
import { EducationApi } from '../data-access/education.api';
import { TeachingAssignmentItem } from '../data-access/models';
import { TeacherDetailsPage } from './teachers';

const teacher = {
  userId: 't1',
  fullName: 'سارة',
  fullNameEn: null,
  email: 'sara@example.test',
  employeeCode: null,
  isActive: true,
  primarySubjectId: null,
  subjects: [],
  grades: [],
  specializations: [],
  branchIds: [],
};

describe('the teaching assignments on the page of a teacher', () => {
  async function open(may: (code: string) => boolean) {
    const answers: Subject<TeachingAssignmentItem[]>[] = [];
    TestBed.configureTestingModule({
      imports: [TranslocoTestingModule.forRoot({ langs: { en: {} } })],
      providers: [
        provideRouter([]),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: AuthService, useValue: { hasPermission: may } },
        {
          provide: BranchContextService,
          useValue: {
            activeBranchId: signal('b1'),
            activeBranch: signal(null),
            branches: signal([]),
          },
        },
        {
          provide: EducationApi,
          useValue: {
            teacher: () => of(teacher),
            years: () => of([]),
            assignments: () => {
              const answer = new Subject<TeachingAssignmentItem[]>();
              answers.push(answer);
              return answer;
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(TeacherDetailsPage);
    fixture.componentRef.setInput('id', 't1');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('سارة');
    return { el, answers, settle: () => fixture.whenStable() };
  }

  it('are "none" only when that was read, and can be read again after a failure', async () => {
    const { el, answers, settle } = await open(() => true);
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    expect(el.textContent).not.toContain('education.teachers.noAssignments');
    answers[0].error({ status: 503, code: 'unexpected' });
    await settle();
    expect(el.textContent).not.toContain('education.teachers.noAssignments');
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    answers[1].next([]);
    await settle();
    expect(el.textContent).toContain('education.teachers.noAssignments');
  });

  it('do not show to who may not see them', async () => {
    const { el, answers } = await open((code) => code !== 'education.assignments.view');
    expect(answers).toHaveLength(0);
    expect(el.textContent).not.toContain('education.teachers.assignments');
  });
});
