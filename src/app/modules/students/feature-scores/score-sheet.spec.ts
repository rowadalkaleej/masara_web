import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { BranchContextService, provideTheme } from '@core';
import { Observable, Subject, of } from 'rxjs';
import { ScoreSheet } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { ScoreSheetPage } from './score-sheet';
import {
  canBePressed,
  expectFocusOn,
  expectFocusNotNowOn,
  expectFocusWaitsOn,
} from '@shared/testing';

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
  async function open(saving: Observable<ScoreSheet> = of(sheet)) {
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
            groups: () => of([{ id: 'g1', nameAr: 'فصل', nameEn: 'Class' }]),
            sheetSubjects: () => of([{ scale, canEnter: true }]),
            masteryLevels: () => of([]),
            saveSheet: () => saving,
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
    const enter = async (mark: string) => {
      const cell = el.querySelector<HTMLInputElement>('[data-cell="0:0"]')!;
      cell.value = mark;
      cell.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    const subjects = async () => {
      el.querySelector<HTMLElement>('#score-subject')!.click();
      await fixture.whenStable();
      const option = [...document.querySelectorAll('mat-option')].at(-1)!;
      return [...option.querySelectorAll('bdi')].map((name) => name.textContent);
    };
    return { el, answers, enter, subjects, settle: () => fixture.whenStable() };
  }

  it('has the two names of a subject as elements of their own', async () => {
    const { subjects } = await open();
    expect(await subjects()).toEqual([scale.subjectNameAr, scale.subjectNameEn]);
  });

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

  it('has "Save" only with a change, which waits while it is sent and keeps the focus when it is refused', async () => {
    const saved = new Subject<ScoreSheet>();
    const { el, answers, settle, enter } = await open(saved);
    answers[0].next(sheet);
    await settle();
    const save = [...el.querySelectorAll('button')].find((b) =>
      b.textContent.includes('common.save'),
    )!;
    save.focus();
    expectFocusNotNowOn('common.save', 'common.nothingToSave');
    await enter('15');
    save.focus();
    save.click();
    await settle();
    expectFocusWaitsOn('common.save');
    saved.error({ status: 503, code: 'unexpected' });
    await settle();
    expect(canBePressed(expectFocusOn('common.save'))).toBe(true);
  });

  it('keeps the sheet in sight while it is read again after saving', async () => {
    const { el, answers, settle, enter } = await open();
    answers[0].next(sheet);
    await settle();
    await enter('15');
    const save = [...el.querySelectorAll('button')].find((b) =>
      b.textContent.includes('common.save'),
    )!;
    save.focus();
    save.click();
    await settle();
    expect(answers).toHaveLength(2);
    expect(el.querySelector('tbody')!.textContent).toContain('RA-7');
    answers[1].next(sheet);
    await settle();
    expectFocusNotNowOn('common.save', 'common.nothingToSave');
  });
});
