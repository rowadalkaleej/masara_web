import { HttpParams } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  APP_CONFIG,
  AuthService,
  BranchContextService,
  DEFINITION_TYPES,
  provideHttp,
  provideTheme,
} from '@core';
import { EDUCATION_DEFINITION_TYPES } from '@modules/education';
import { of } from 'rxjs';
import { AssignmentDialog, TeachingAssignmentsPage } from './assignments';
import { whyNot } from '@shared/testing';

const named = (id: string, name: string) => ({ id, code: id, nameAr: name, nameEn: name });
const lead = {
  assignmentId: 'a1',
  userId: 'u2',
  fullName: 'Noura',
  fullNameEn: null,
  stillTeacher: true,
};
const slot = { kind: 'Subject', gradeSubjectId: 'gs1', gradeId: 'gr1', subjectId: 's1' };
const ANSWERS = {
  years: [{ ...named('y1', 'Year one'), status: 'Active' }],
  terms: [{ ...named('t1', 'Autumn'), academicYearId: 'y1', isCurrent: true }],
  grades: [named('gr1', 'Grade one')],
  subjects: [named('s1', 'Reading')],
  coverage: {
    unassigned: 1,
    rows: [
      { ...slot, groupId: 'g1', lead, coTeachers: [] },
      { ...slot, groupId: null, lead: null, coTeachers: [] },
    ],
  },
  assignments: [{ id: 'a1', userId: 'u2', teacherName: 'Noura', teacherNameEn: null, version: 1 }],
  groups: {
    items: [{ ...named('g1', 'Group one'), academicYearId: 'y1' }],
    page: 1,
    pageSize: 100,
    totalCount: 1,
  },
};
type Part = keyof typeof ANSWERS;

/** An answer can depend on the page that was asked for. */
const answerOf = (answer: unknown, params: HttpParams): object =>
  typeof answer === 'function' ? answer(Number(params.get('page'))) : (answer as object);

/** 101 groups, of which the API gives 100 in a page. `g1` is the last one. */
const manyGroups = (page: number) => ({
  items:
    page === 1
      ? Array.from({ length: 100 }, (_, i) => named(`other${i}`, 'Other'))
      : [named('g1', 'Group one')],
  page,
  pageSize: 100,
  totalCount: 101,
});
const ENDS: [RegExp, Part][] = [
  [/\/academic-years$/, 'years'],
  [/\/terms$/, 'terms'],
  [/\/grades\/lookup$/, 'grades'],
  [/\/subjects\/lookup$/, 'subjects'],
  [/\/assignments\/coverage$/, 'coverage'],
  [/\/assignments$/, 'assignments'],
  [/\/groups$/, 'groups'],
];

describe('TeachingAssignmentsPage', () => {
  /** Opens the page while these parts cannot be read. */
  const open = (...broken: Part[]) => openAs(() => true, ANSWERS, broken);

  async function openAs(
    may: (permission: string) => boolean,
    answers: Record<Part, unknown>,
    broken: Part[] = [],
    provided: Provider[] = [],
  ) {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttp(),
        provideHttpClientTesting(),
        provideTheme(),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: DEFINITION_TYPES, multi: true, useValue: EDUCATION_DEFINITION_TYPES },
        { provide: AuthService, useValue: { accessToken: () => null, hasPermission: may } },
        provided,
      ],
    });
    TestBed.inject(BranchContextService).replace({
      userId: 'u1',
      branches: [{ ...named('b1', 'Riyadh'), isActive: true, roles: [] }],
      activeBranchId: 'b1',
    });
    const fixture = TestBed.createComponent(TeachingAssignmentsPage);
    const http = TestBed.inject(HttpTestingController);
    const el = fixture.nativeElement as HTMLElement;
    /** What was asked, once it is answered. */
    const settle = async (failing: Part[] = []) => {
      const asked: Part[] = [];
      for (let i = 0; i < 3; i++) {
        await fixture.whenStable();
        for (const r of http.match(() => true).filter((r) => !r.cancelled)) {
          const part = ENDS.find(([end]) => end.test(r.request.url))![1];
          asked.push(part);
          if (failing.includes(part)) r.flush(null, { status: 503, statusText: 'Unavailable' });
          else r.flush(answerOf(answers[part], r.request.params));
        }
      }
      await fixture.whenStable();
      return asked;
    };
    await settle(broken);
    const button = (name: string) =>
      [...el.querySelectorAll('button')].find(
        (b) => b.textContent.trim() === name || b.getAttribute('aria-label') === name,
      );
    return {
      ...{ el, http, settle, button, stable: () => fixture.whenStable() },
      rows: () => [...el.querySelectorAll<HTMLElement>('tbody tr')],
      assign: (row: HTMLElement) =>
        row.querySelector('button[aria-label="education.assignments.assign"]'),
      notices: () => [...el.querySelectorAll('[role=alert]')].map((a) => a.textContent.trim()),
      teachers: () =>
        el.querySelector<HTMLElement>('[aria-label="education.assignments.teacher"]')!,
      retry: async () => {
        button('common.retry')!.click();
        return settle();
      },
    };
  }

  it('shows no list when the coverage could not be read', async () => {
    const { rows, notices, retry, el } = await open('coverage');
    expect(rows()).toHaveLength(0);
    expect(notices()).toEqual(['common.loadFailed']);
    expect(el.textContent).not.toContain('education.assignments.empty');
    expect(await retry()).toEqual(['coverage']);
    expect(rows()).toHaveLength(2);
  });

  it('keeps the rows without the groups, and assigns nobody to a group that it cannot name', async () => {
    const { rows, notices, retry, assign, el } = await open('groups');
    expect(rows()).toHaveLength(2);
    expect(rows()[0].textContent).toContain('audit.nameUnavailable');
    expect(rows()[1].textContent).toContain('education.assignments.wholeGrade');
    expect(assign(rows()[0])).toBeNull();
    expect(assign(rows()[1])).not.toBeNull();
    expect(notices()).toEqual(['education.assignments.partFailed']);
    expect(el.textContent).toContain('education.assignments.unassigned');

    expect(await retry()).toEqual(['groups']);
    expect(notices()).toEqual([]);
    expect(rows()[0].textContent).toContain('g1 · Group one');
    expect(assign(rows()[0])).not.toBeNull();
  });

  it('asks for the target year before it copies, and says so at the button', async () => {
    const { button } = await openAs(() => true, ANSWERS);
    button('education.assignments.copy')!.click();
    const copy = () =>
      [...document.querySelectorAll<HTMLElement>('mat-dialog-actions button')].at(-1)!;
    await vi.waitFor(() => expect(whyNot(copy())).toBe('education.groups.chooseTargetYear'));
    copy().click();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(document.querySelector('mat-dialog-actions')).not.toBeNull();
  });

  it('names a group beyond the first hundred of the branch', async () => {
    const { rows, notices } = await openAs(() => true, { ...ANSWERS, groups: manyGroups });
    expect(rows()[0].textContent).toContain('g1 · Group one');
    expect(notices()).toEqual([]);
  });

  it('keeps the rows without the assignments, but changes none and says so in the filter', async () => {
    const { rows, notices, retry, assign, teachers, button } = await open('assignments');
    expect(rows()[0].textContent).toContain('Noura');
    expect(whyNot(button('Noura')!)).toBe('common.loadFailed');
    expect(assign(rows()[0])).not.toBeNull();
    expect(notices()).toEqual(['education.assignments.partFailed']);
    const filter = teachers().closest('app-list-select')!;
    expect(filter.textContent).toContain('education.assignments.allTeachers');
    expect(filter.querySelector('[role=status]')!.textContent).toBe('common.loadFailed');

    expect(await retry()).toEqual(['assignments']);
    expect(notices()).toEqual([]);
    expect(whyNot(button('Noura')!)).toBeNull();
    expect(filter.querySelector('[role=status]')!.textContent).toBe('');
  });

  it('does not say "none" for a name that is not among those that were read', async () => {
    const { rows } = await openAs(() => true, { ...ANSWERS, grades: [], subjects: [] });
    const cells = [...rows()[0].querySelectorAll('td')].map((c) => c.textContent.trim());
    expect(cells.slice(0, 2)).toEqual(['audit.nameUnavailable', 'audit.nameUnavailable']);
  });

  it('does not say for good that a group loads when it may not be asked for', async () => {
    const { rows } = await openAs((p) => p !== 'education.groups.view', ANSWERS);
    expect(rows()[0].textContent).toContain('audit.nameUnavailable');
    expect(rows()[0].textContent).not.toContain('…');
  });

  it.each(['grades', 'subjects'] as const)(
    'does not say "none" for the names of %s that could not be read, and assigns nobody there',
    async (part) => {
      const { rows, notices, retry, assign } = await open(part);
      expect(rows()[0].textContent).toContain('audit.nameUnavailable');
      expect(assign(rows()[1])).toBeNull();
      expect(notices()).toEqual(['education.assignments.partFailed']);
      expect(await retry()).toEqual([part]);
      expect(rows()[0].textContent).toContain('Grade one');
      expect(rows()[0].textContent).toContain('Reading');
      expect(assign(rows()[1])).not.toBeNull();
    },
  );

  it('opens an assignment again only once the coverage and the assignments are read again', async () => {
    const dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };
    const { button, stable, http, assign, rows } = await openAs(
      () => true,
      ANSWERS,
      [],
      [{ provide: MatDialog, useValue: dialog }],
    );
    const name = button('Noura')!;
    const waits = async () => {
      name.click();
      (assign(rows()[0]) as HTMLElement).click();
      await stable();
      return dialog.open.mock.calls.length === 1 && name.getAttribute('aria-disabled') === 'true';
    };
    name.focus();
    name.click();
    await stable();
    expect(dialog.open).toHaveBeenCalledWith(
      AssignmentDialog,
      expect.objectContaining({ data: expect.objectContaining({ teacher: 'Noura' }) as unknown }),
    );
    expect(await waits()).toBe(true);
    const asked = (end: RegExp) => http.expectOne((r) => end.test(r.url));
    asked(/coverage$/).flush(ANSWERS.coverage);
    await stable();
    expect(await waits()).toBe(true);
    asked(/assignments$/).flush(ANSWERS.assignments);
    await stable();
    expect(button('Noura')).toBe(name);
    expect(document.activeElement).toBe(name);
    expect(name.getAttribute('aria-disabled')).toBeNull();
    name.click();
    await stable();
    expect(dialog.open).toHaveBeenCalledTimes(2);
  });

  describe('gives the focus of an assignment that is removed', () => {
    const co = { ...lead, assignmentId: 'a2', userId: 'u3', fullName: 'Hind' };
    const row = (more: object) => ({
      ...ANSWERS.coverage,
      rows: [{ ...ANSWERS.coverage.rows[0], ...more }, ANSWERS.coverage.rows[1]],
    });

    async function remove(before: object, after: object) {
      const dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };
      const page = await openAs(
        () => true,
        { ...ANSWERS, coverage: row(before) },
        [],
        [{ provide: MatDialog, useValue: dialog }],
      );
      // The dialog removes it, and gives the focus back to the name that opened it.
      const name = page.button('Noura')!;
      name.focus();
      name.click();
      await page.stable();
      page.http.expectOne((r) => /coverage$/.test(r.url)).flush(row(after));
      page.http.expectOne((r) => /assignments$/.test(r.url)).flush(ANSWERS.assignments);
      await page.stable();
      return page;
    }

    it('to the button that assigns somebody to the same place', async () => {
      const { rows, assign } = await remove({}, { lead: null });
      expect(document.activeElement).toBe(assign(rows()[0]));
    });

    it('to the next teacher of the same place', async () => {
      const { button } = await remove({ coTeachers: [co] }, { lead: null, coTeachers: [co] });
      expect(document.activeElement).toBe(button('Hind'));
    });
  });
});
