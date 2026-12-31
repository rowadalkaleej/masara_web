import { GroupResultRow } from '../data-access/models';
import { SP } from '../data-access/permissions';
import { UNAVAILABLE, openPart } from '../testing';
import { ResultsApproval } from './results-approval';

/** Two of the marks are missing yet, and nobody has saved a result. */
const row: GroupResultRow = {
  ...{ studentId: 's1', studentNumber: 'RA-1', status: 'Active' },
  ...{ fullNameAr: 'سالم', fullNameEn: 'Salem' },
  canOpenFile: true,
  year: {
    ...{ academicYearId: 'y1', enrolmentId: 'e1', branchId: 'ruh', gradeId: 'gr1' },
    ...{ gradeNameAr: null, gradeNameEn: null, terms: [], subjects: [], result: null },
    calculated: {
      ...{ totalWeighted: 87.5, average: 87.456, gpa: null, generalGrade: null },
      ...{ allPassed: false, complete: false },
    },
  },
};
/** Changed branch since that year: the file belongs to the branch of now. */
const elsewhere: GroupResultRow = {
  ...{ ...row, studentId: 's2', fullNameAr: 'فهد', fullNameEn: 'Fahd' },
  ...{ status: null, canOpenFile: false, year: { ...row.year, enrolmentId: 'e2' } },
};
/** The student with a result that was saved so many times. */
const saved = (of: GroupResultRow, version: number, conductMark: number) => ({
  ...of,
  year: {
    ...of.year,
    result: { id: 'yr1', status: 'Draft', publishedAt: null, conductMark, version },
  },
});

const YEARS = [
  { id: 'y2', nameAr: 'العام القادم', nameEn: 'Next year', status: 'Planned' },
  { id: 'y1', nameAr: 'هذا العام', nameEn: 'This year', status: 'Active' },
  { id: 'y0', nameAr: 'العام القديم', nameEn: 'Old year', status: 'Archived' },
];

describe('the approval of results', () => {
  async function open(years: object[] = YEARS) {
    const { el, http, settle } = await openPart(ResultsApproval, [SP.resultsApprove], () => ({}));
    http.expectOne('/api/v1/education/academic-years?includeArchived=true').flush(years);
    await settle();
    /** The groups of the year that is chosen, which is asked for. */
    const groupsOf = async (year: string) => {
      const request = http.expectOne((r) => r.url === '/api/v1/education/groups');
      expect(request.request.params.get('academicYearId')).toBe(year);
      request.flush({ items: [{ id: 'g1', nameAr: 'فصل', nameEn: 'Class' }] });
      await settle();
    };
    return {
      ...{ el, http, settle, groupsOf },
      results: () => http.expectOne('/api/v1/students/results/groups/g1'),
      dialog: () => document.querySelector('app-year-result-dialog'),
      /** What the list offers, once it is open. */
      offered: async (id: string) => {
        el.querySelector<HTMLElement>(`#${id}`)!.click();
        await settle();
        return [...document.querySelectorAll<HTMLElement>('mat-option')];
      },
      openOf: (name: string) =>
        [...el.querySelectorAll('tbody tr')]
          .find((tr) => tr.textContent.includes(name))!
          .querySelector('button')!,
    };
  }

  async function openGroup() {
    const page = await open();
    await page.groupsOf('y1');
    (await page.offered('results-group')).find((o) => o.textContent.includes('فصل'))!.click();
    await page.settle();
    return page;
  }

  it('asks for a group, says that its results load, and only then that it has no students', async () => {
    const { el, results, settle, groupsOf, offered } = await open();
    await groupsOf('y1');
    expect(el.textContent).toContain('students.approval.pick');
    expect(el.querySelector('app-skeleton')).toBeNull();

    (await offered('results-group'))[0].click();
    await settle();
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    expect(el.textContent).not.toContain('students.scores.noStudents');

    results().flush([]);
    await settle();
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.textContent).toContain('students.scores.noStudents');
  });

  it('says that the results could not be read, and tries again', async () => {
    const { el, results, settle } = await openGroup();
    results().flush(null, UNAVAILABLE);
    await settle();
    expect(el.textContent).not.toContain('students.scores.noStudents');
    el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
    await settle();
    results().flush([row]);
    await settle();
    expect(el.querySelector('a[href="/students/s1"]')).not.toBeNull();
    const cells = [...el.querySelectorAll('td')].map((td) => td.textContent.trim());
    expect(cells.slice(1)).toEqual([
      ...['87.46', '—', '—', 'students.results.incompleteShort', 'students.approval.open'],
    ]);
  });

  it('keeps the focus on "Open" after the dialog, and opens a result again only once it is read again', async () => {
    const { results, settle, openOf, dialog, http } = await openGroup();
    results().flush([row]);
    await settle();
    const button = openOf('سالم');
    button.focus();
    button.click();
    await settle();
    dialog()!.querySelector<HTMLButtonElement>('[mat-dialog-close]')!.click();
    await settle();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    button.click();
    await settle();
    expect(dialog()).toBeNull();

    results().flush([saved(row, 7, 90)]);
    await settle();
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-disabled')).toBeNull();
    button.click();
    await settle();
    dialog()!
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    const sent = http.expectOne('/api/v1/students/enrolments/e1/year-result');
    expect(sent.request.headers.get('If-Match')).toBe('"7"');
  });

  it('keeps the focus on the same student when another one comes before them meanwhile', async () => {
    const { results, settle, openOf, dialog } = await openGroup();
    results().flush([row]);
    await settle();
    openOf('سالم').focus();
    openOf('سالم').click();
    await settle();
    dialog()!.querySelector<HTMLButtonElement>('[mat-dialog-close]')!.click();
    await settle();
    results().flush([elsewhere, row]);
    await settle();
    expect(document.activeElement).toBe(openOf('سالم'));
  });

  it('links a name to the file only when the reader may open it, and opens the result of both', async () => {
    const { el, results, settle } = await openGroup();
    results().flush([row, elsewhere]);
    await settle();

    const names = [...el.querySelectorAll('tbody tr')].map((tr) => tr.querySelector('td')!);
    expect(names.map((td) => td.textContent.trim())).toEqual(['سالم', 'فهد']);
    expect(names.map((td) => td.querySelector('a')?.getAttribute('href'))).toEqual([
      ...['/students/s1', undefined],
    ]);
    expect(el.querySelectorAll('tbody button')).toHaveLength(2);
  });

  it('shows what somebody else saved meanwhile, also of a student whose file the reader may not open', async () => {
    const { results, settle, openOf, dialog, http } = await openGroup();
    results().flush([row, saved(elsewhere, 1, 80)]);
    await settle();
    openOf('فهد').click();
    await settle();
    const approve = async () => {
      [...dialog()!.querySelectorAll('button')]
        .find((b) => b.textContent.includes('students.scores.approve'))!
        .click();
      await settle();
      return http.expectOne('/api/v1/students/enrolments/e2/year-result/approve');
    };
    const refused = await approve();
    expect(refused.request.headers.get('If-Match')).toBe('"1"');
    refused.flush({ code: 'common.concurrency_conflict' }, { status: 409, statusText: 'Conflict' });
    await settle();
    results().flush([row, saved(elsewhere, 2, 55)]);
    await settle();
    expect(dialog()!.querySelector('[role=alert]')!.textContent).toContain(
      'definitions.errors.concurrency_conflict',
    );
    expect(dialog()!.querySelector<HTMLInputElement>('#yr-conduct')!.value).toBe('55');
    expect((await approve()).request.headers.get('If-Match')).toBe('"2"');
  });

  it('begins with the active year, and offers the archived ones too, marked as such', async () => {
    const { groupsOf, offered, settle } = await open();
    await groupsOf('y1');
    const years = await offered('results-year');
    expect(years.map((o) => o.textContent.trim())).toEqual([
      ...['العام القادم', 'هذا العام', 'students.approval.archivedYear'],
    ]);
    years[2].click();
    await settle();
    await groupsOf('y0');
  });

  it('begins with a year that is not archived when none is active', async () => {
    const { groupsOf } = await open([YEARS[2], YEARS[0]]);
    await groupsOf('y2');
  });
});
