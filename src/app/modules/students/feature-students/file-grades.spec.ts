import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService, provideTheme } from '@core';
import { Subject } from 'rxjs';
import { StudentDetails, YearResults } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { FileGrades } from './file-tabs';

describe('the grades of a student', () => {
  it('says that they could not be read, never that there are none, and tries again', async () => {
    const answers: Subject<YearResults[]>[] = [];
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTheme(),
        { provide: AuthService, useValue: { hasPermission: () => true } },
        {
          provide: StudentsApi,
          useValue: {
            results: () => {
              const answer = new Subject<YearResults[]>();
              answers.push(answer);
              return answer;
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(FileGrades);
    fixture.componentRef.setInput('student', { id: 's1' } as StudentDetails);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    answers[0].error({ status: 503, code: 'unexpected' });
    await fixture.whenStable();
    expect(el.textContent).not.toContain('students.results.none');
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await fixture.whenStable();
    answers[1].next([]);
    await fixture.whenStable();
    expect(el.textContent).toContain('students.results.none');
  });
});
