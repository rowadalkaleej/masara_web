import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { BranchContextService, provideTheme } from '@core';
import { Subject, of } from 'rxjs';
import { ScoreSheet } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { ScoreSheetPage } from './score-sheet';

const scale = {
  gradeSubjectId: 'gs1',
  subjectNameAr: 'علوم',
  subjectNameEn: 'Science',
  maxMark: 50,
  passMark: 25,
  layout: 'Marks',
};
const sheet = {
  groupId: 'g1',
  termId: 't1',
  period: null,
  scale,
  components: [{ id: 'c1', nameAr: 'اختبار', nameEn: 'Test', maxMark: 20 }],
  canEnter: true,
  canApprove: false,
  yearOpen: true,
  rows: [
    {
      enrolmentId: 'e1',
      studentNumber: 'RA-7',
      fullNameAr: 'سالم',
      fullNameEn: 'Salem',
      marks: [],
    },
  ],
} as unknown as ScoreSheet;

describe('the entry of scores', () => {
  /** Opens the sheet of the only group and subject. */
  async function open() {
    const answers: Subject<ScoreSheet>[] = [];
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTheme(),
        {
          provide: BranchContextService,
          useValue: { activeBranch: signal(null), activeBranchId: signal('b1') },
        },
        {
          provide: StudentsApi,
          useValue: {
            years: () => of([{ id: 'y1', nameAr: 'عام', nameEn: 'Year', status: 'Active' }]),
            year: () =>
              of({
                terms: [{ id: 't1', kind: 'Regular', nameAr: 'ف', nameEn: 'T', status: 'Active' }],
              }),
            groups: () => of({ items: [{ id: 'g1', nameAr: 'فصل', nameEn: 'Class' }] }),
            sheetSubjects: () => of([{ scale, canEnter: true }]),
            masteryLevels: () => of([]),
            saveSheet: () => of(sheet),
            sheet: () => {
              const answer = new Subject<ScoreSheet>();
              answers.push(answer);
              return answer;
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ScoreSheetPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('students.scores.pick');
    el.querySelector<HTMLElement>('#score-group')!.click();
    await fixture.whenStable();
    [...document.querySelectorAll<HTMLElement>('mat-option')]
      .find((o) => o.textContent!.includes('فصل'))!
      .click();
    await fixture.whenStable();
    return { el, answers, settle: () => fixture.whenStable() };
  }

  it('says that a sheet loads until it is there', async () => {
    const { el, answers, settle } = await open();
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    answers[0].next(sheet);
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.querySelector('tbody')!.textContent).toContain('RA-7');
  });

  it('says that a sheet could not be read, and tries again', async () => {
    const { el, answers, settle } = await open();
    answers[0].error({ status: 503, code: 'unexpected' });
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    answers[1].next(sheet);
    await settle();
    expect(el.querySelector('app-load-failed')).toBeNull();
    expect(el.querySelector('tbody')!.textContent).toContain('RA-7');
  });

  it('keeps the sheet in sight while it is read again after saving', async () => {
    const { el, answers, settle } = await open();
    answers[0].next(sheet);
    await settle();
    const cell = el.querySelector<HTMLInputElement>('[data-cell="0:0"]')!;
    cell.value = '15';
    cell.dispatchEvent(new Event('change'));
    await settle();
    [...el.querySelectorAll('button')].find((b) => b.textContent!.includes('common.save'))!.click();
    await settle();
    expect(answers).toHaveLength(2);
    expect(el.querySelector('tbody')!.textContent).toContain('RA-7');
  });
});
