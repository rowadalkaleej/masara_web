import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BranchContextService, NavBadgesService, NotificationService } from '@core';
import { GroupResultRow } from '../data-access/models';
import { SP } from '../data-access/permissions';
import { PERMISSIONS, UNAVAILABLE, overMockedApi, signIn } from '../testing';
import { studentsRoutes } from '../students.routes';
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

const CLASS = { id: 'g1', nameAr: 'فصل', nameEn: 'Class' };
const WAITING = '/api/v1/students/results/waiting';
/** So many results of a group wait. */
const waiting = (groupId: string, count: number, of: object = {}) => ({
  ...{ academicYearId: 'y1', branchId: 'ruh', groupId, count },
  ...of,
});

describe('the approval of results', () => {
  async function open(years: object[] = YEARS, query = '') {
    TestBed.configureTestingModule(
      overMockedApi({ students: { approval: { groupWaiting: '({{name}}, {{n}})' } } }),
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [{ path: 'students/results', component: ResultsApproval }],
          withComponentInputBinding(),
        ),
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    await signIn([SP.resultsApprove]);
    const harness = await RouterTestingHarness.create(`/students/results${query}`);
    const http = TestBed.inject(HttpTestingController);
    const el = harness.fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await harness.fixture.whenStable();
    };
    http.expectOne('/api/v1/education/academic-years?includeArchived=true').flush(years);
    await settle();
    /** The groups of the year that is chosen, which is asked for. */
    const groupsOf = async (year: string, groups: object[] = [CLASS]) => {
      const request = http.expectOne((r) => r.url === '/api/v1/education/groups');
      expect(request.request.params.get('academicYearId')).toBe(year);
      request.flush({ items: groups });
      await settle();
    };
    return {
      ...{ el, http, settle, groupsOf },
      address: () => TestBed.inject(Router).url,
      waits: () => http.expectOne(WAITING),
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

  describe('the address', () => {
    it('opens the year and the group that it names', async () => {
      const { el, groupsOf, results, settle } = await open(YEARS, '?year=y0&group=g1');
      await groupsOf('y0');
      results().flush([row]);
      await settle();
      expect(el.textContent).toContain('سالم');
      expect(el.querySelector('#results-year')!.textContent).toContain(
        'students.approval.archivedYear',
      );
      expect(el.querySelector('#results-group')!.textContent).toContain('فصل');
    });

    it('opens a group that is beyond the first page of the groups', async () => {
      const { el, http, results, settle } = await open(YEARS, '?year=y1&group=g1');
      const many = Array.from({ length: 100 }, (_, i) => ({ ...CLASS, id: `a${i}` }));
      for (const [page, items] of [
        ['1', many],
        ['2', [CLASS]],
      ] as const) {
        const asked = http.expectOne((r) => r.url === '/api/v1/education/groups');
        expect(asked.request.params.get('page')).toBe(page);
        expect(asked.request.params.get('pageSize')).toBe('100');
        asked.flush({ items, totalCount: 101 });
        await settle();
      }
      results().flush([row]);
      await settle();
      expect(el.textContent).toContain('سالم');
      expect(el.querySelector('#results-group')!.textContent).toContain('فصل');
    });

    it('keeps the year and the group that are chosen, and drops the group with the year', async () => {
      const { address, offered, groupsOf, settle } = await openGroup();
      expect(address()).toBe('/students/results?year=y1&group=g1');
      (await offered('results-year'))[2].click();
      await settle();
      await groupsOf('y0');
      expect(address()).toBe('/students/results?year=y0');
    });

    it.each([
      ['a year that is not known', '?year=gone&group=g1', 'y1', []],
      ['a group that is not of the year', '?year=y1&group=other', 'y1', [CLASS]],
    ])('begins as without one for %s', async (_, query, year, groups) => {
      const { el, http, groupsOf } = await open(YEARS, query);
      await groupsOf(year, groups);
      http.expectNone((r) => r.url.includes('/results/groups/'));
      expect(el.textContent).toContain('students.approval.pick');
      expect(el.querySelector('app-load-failed')).toBeNull();
    });
  });

  it('opens in the branch that a link names', async () => {
    TestBed.configureTestingModule(overMockedApi());
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [{ path: 'students', children: studentsRoutes }],
          withComponentInputBinding(),
        ),
      ],
    });
    await signIn([SP.resultsApprove]);
    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const opened = router.navigateByUrl('/students/results?inBranch=jed&year=y1&group=g1');
    await vi.waitFor(() =>
      http
        .expectOne((r) => r.url === PERMISSIONS)
        .flush({ branchId: 'jed', permissions: [SP.resultsApprove] }),
    );
    await opened;
    expect(TestBed.inject(BranchContextService).activeBranchId()).toBe('jed');
    expect(router.url).toBe('/students/results?year=y1&group=g1');
  });

  it('has the menu count again after a result was approved, and not when the dialog only closes', async () => {
    const { results, settle, openOf, dialog, http } = await openGroup();
    const refresh = vi.spyOn(TestBed.inject(NavBadgesService), 'refresh');
    results().flush([saved(row, 1, 90)]);
    await settle();
    const close = async () => {
      dialog()!.querySelector<HTMLButtonElement>('[mat-dialog-close]')!.click();
      await settle();
      results().flush([saved(row, 1, 90)]);
      await settle();
    };
    openOf('سالم').click();
    await settle();
    await close();
    expect(refresh).not.toHaveBeenCalled();

    openOf('سالم').click();
    await settle();
    [...dialog()!.querySelectorAll('button')]
      .find((b) => b.textContent.includes('students.scores.approve'))!
      .click();
    await settle();
    http
      .expectOne('/api/v1/students/enrolments/e1/year-result/approve')
      .flush({ ...saved(row, 2, 90).year.result, status: 'Approved' });
    await settle();
    expect(refresh).toHaveBeenCalledExactlyOnceWith(true);
    await close();
  });

  describe('how many results wait', () => {
    const TWO = [CLASS, { id: 'g2', nameAr: 'فصل آخر', nameEn: 'Another' }];
    const texts = (options: HTMLElement[]) => options.map((o) => o.textContent.trim());

    it('stands with each group of the branch and the year, and is read again after a dialog', async () => {
      const { groupsOf, waits, offered, settle, results, openOf, dialog, el } = await open();
      await groupsOf('y1', TWO);
      waits().flush([
        waiting('g1', 3),
        waiting('g1', 7, { academicYearId: 'y0' }),
        waiting('g1', 8, { branchId: 'jed' }),
      ]);
      await settle();
      const options = await offered('results-group');
      expect(texts(options)).toEqual(['(فصل, 3)', 'فصل آخر']);
      options[0].click();
      await settle();
      results().flush([row]);
      await settle();
      openOf('سالم').click();
      await settle();
      dialog()!.querySelector<HTMLButtonElement>('[mat-dialog-close]')!.click();
      await settle();
      results().flush([row]);
      waits().flush([waiting('g1', 2)]);
      await settle();
      expect(el.querySelector('#results-group')!.textContent).toContain('(فصل, 2)');
    });

    it.each([503, 403])('is left out when it cannot be read: %i', async (status) => {
      const { el, groupsOf, waits, offered, settle } = await open();
      await groupsOf('y1', TWO);
      waits().flush(null, { status, statusText: 'No' });
      await settle();
      expect(texts(await offered('results-group'))).toEqual(['فصل', 'فصل آخر']);
      expect(el.querySelector('app-load-failed')).toBeNull();
      expect(TestBed.inject(NotificationService).notifications()).toEqual([]);
    });
  });
});
