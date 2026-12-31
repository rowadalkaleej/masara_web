import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { BranchContextService, provideTheme } from '@core';
import { NEVER, Subject, of } from 'rxjs';
import { GroupResultRow, YearResultItem } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { ResultsApproval } from './results-approval';

/** Two of the marks are missing yet, and nobody has saved a result. */
const row: GroupResultRow = {
  ...{ studentId: 's1', studentNumber: 'RA-1', status: 'Active' },
  ...{ fullNameAr: 'سالم', fullNameEn: 'Salem' },
  canOpenFile: true,
  year: {
    ...{ academicYearId: 'y1', enrolmentId: 'e1', branchId: 'b1', gradeId: 'gr1' },
    ...{ gradeNameAr: null, gradeNameEn: null, terms: [], subjects: [], result: null },
    calculated: {
      ...{ totalWeighted: 87.5, average: 87.456, gpa: null, generalGrade: null },
      ...{ allPassed: false, complete: false },
    },
  },
};

const saved = { id: 'yr1', status: 'Draft', publishedAt: null, version: 7 } as YearResultItem;

describe('the approval of results', () => {
  async function open() {
    const saveYearResult = vi.fn(() => NEVER);
    const answers: Subject<GroupResultRow[]>[] = [];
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
        {
          provide: BranchContextService,
          useValue: { activeBranch: signal(null), activeBranchId: signal('b1') },
        },
        {
          provide: StudentsApi,
          useValue: {
            years: () => of([{ id: 'y1', nameAr: 'عام', nameEn: 'Year', status: 'Active' }]),
            groups: () => of({ items: [{ id: 'g1', nameAr: 'فصل', nameEn: 'Class' }] }),
            groupResults: () => {
              const answer = new Subject<GroupResultRow[]>();
              answers.push(answer);
              return answer;
            },
            saveYearResult,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ResultsApproval);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return {
      el,
      answers,
      saveYearResult,
      settle: () => fixture.whenStable(),
      choose: async (id: string, option: string) => {
        el.querySelector<HTMLElement>(`#${id}`)!.click();
        await fixture.whenStable();
        [...document.querySelectorAll<HTMLElement>('mat-option')]
          .find((o) => o.textContent!.includes(option))!
          .click();
        await fixture.whenStable();
      },
    };
  }

  it('asks for a group, says that its results load, and only then that it has no students', async () => {
    const { el, answers, settle, choose } = await open();
    expect(el.textContent).toContain('students.approval.pick');
    expect(el.querySelector('app-skeleton')).toBeNull();

    await choose('results-group', 'فصل');
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    expect(el.textContent).not.toContain('students.scores.noStudents');

    answers[0].next([]);
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.textContent).toContain('students.scores.noStudents');
  });

  it('says that the results could not be read, and tries again', async () => {
    const { el, answers, settle, choose } = await open();
    await choose('results-group', 'فصل');
    answers[0].error({ status: 503, code: 'unexpected' });
    await settle();
    expect(el.textContent).not.toContain('students.scores.noStudents');
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    answers[1].next([row]);
    await settle();
    expect(el.querySelector('a[href="/students/s1"]')).not.toBeNull();
    const cells = [...el.querySelectorAll('td')].map((td) => td.textContent.trim());
    expect(cells.slice(1)).toEqual([
      ...['87.46', '—', '—', 'students.results.incompleteShort', 'students.approval.open'],
    ]);
  });

  it('keeps the focus on "Open" after the dialog, and opens a result again only once it is read again', async () => {
    const { el, answers, saveYearResult, settle, choose } = await open();
    await choose('results-group', 'فصل');
    answers[0].next([row]);
    await settle();
    const button = el.querySelector<HTMLButtonElement>('td button')!;
    const dialog = () => document.querySelector('app-year-result-dialog');
    button.focus();
    button.click();
    await settle();
    dialog()!.querySelector<HTMLButtonElement>('[mat-dialog-close]')!.click();
    await vi.waitFor(() => expect(dialog()).toBeNull());
    await settle();
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    button.click();
    await settle();
    expect(dialog()).toBeNull();

    answers[1].next([{ ...row, year: { ...row.year, result: saved } }]);
    await settle();
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-disabled')).toBeNull();
    button.click();
    await settle();
    dialog()!
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    expect(saveYearResult).toHaveBeenCalledWith('e1', expect.anything(), 7);
  });

  it('links a name to the file only when the reader may open it, and opens the result of both', async () => {
    const { el, answers, settle, choose } = await open();
    await choose('results-group', 'فصل');
    // Changed branch since that year: the file belongs to the branch of now.
    const elsewhere = { studentId: 's2', fullNameAr: 'فهد', fullNameEn: 'Fahd' };
    answers[0].next([row, { ...row, ...elsewhere, canOpenFile: false }]);
    await settle();

    const names = [...el.querySelectorAll('tbody tr')].map((tr) => tr.querySelector('td')!);
    expect(names.map((td) => td.textContent.trim())).toEqual(['سالم', 'فهد']);
    expect(names.map((td) => td.querySelector('a')?.getAttribute('href'))).toEqual([
      ...['/students/s1', undefined],
    ]);
    expect(el.querySelectorAll('tbody button')).toHaveLength(2);
  });
});
