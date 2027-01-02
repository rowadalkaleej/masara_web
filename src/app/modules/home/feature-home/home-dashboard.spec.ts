import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { BranchContextService } from '@core';
import { HomeData, UncoveredCareTeam } from '../data-access/models';
import { buildTasks } from '../data-access/tasks';
import { HomeDashboard } from './home-dashboard';

const uncovered = (id: string): UncoveredCareTeam => ({
  student: {
    id,
    studentNumber: `RA-${id}`,
    fullNameAr: 'طالب',
    fullNameEn: 'Student',
    status: 'Active',
    branchId: 'b1',
  },
  missingCount: 1,
});

const empty: HomeData = {
  students: null,
  education: null,
  overview: null,
  children: [],
  parentItemsToAnswer: [],
  activitiesToDo: [],
  unopenedReports: [],
  unopenedConversations: [],
  nextSessions: [],
  waitingConversations: 0,
  overviewBranches: [],
  reportsOfWhoLeft: [],
  failed: [],
  myStudents: [],
  uncoveredCareTeams: [],
  appointmentsToDecide: [],
  mySections: [],
  myPendingObjectives: [],
  classAccommodations: [],
  sessionStudents: 0,
  sessionsNeedingAction: { items: [], totalCount: 0 },
  worthALook: [],
  careTeamStudents: { items: [], totalCount: 0 },
};

describe("the Branch Manager's dashboard", () => {
  async function open(data: HomeData) {
    TestBed.configureTestingModule({
      imports: [
        HomeDashboard,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: BranchContextService, useValue: { branches: () => [], holdsRole: () => false } },
      ],
    });
    const fixture = TestBed.createComponent(HomeDashboard);
    fixture.componentRef.setInput('data', data);
    fixture.componentRef.setInput('branchNames', new Map());
    fixture.componentRef.setInput('tasks', buildTasks(data, new Map()));
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('has a line for each care team that misses a required specialization, opening that care team', async () => {
    // Two students can have the same name.
    const { fixture, el } = await open({
      ...empty,
      uncoveredCareTeams: [uncovered('1'), uncovered('2')],
    });
    const lines = [...el.querySelectorAll('app-task-row')];
    expect(lines.map((l) => l.querySelector('a')!.getAttribute('href'))).toEqual([
      '/diagnosis/students/1',
      '/diagnosis/students/2',
    ]);
    expect(lines[0].textContent).toContain('home.tasks.uncoveredCareTeam');
    expect(lines[0].textContent).toContain('طالب');
    expect(lines[1].textContent).toContain('RA-2');

    fixture.componentRef.setInput('tasks', []);
    await fixture.whenStable();
    expect(el.querySelectorAll('app-task-row')).toHaveLength(0);
  });

  it('has a list of what needs action, whose rows have their parts apart for a screen reader', async () => {
    const { el } = await open({ ...empty, uncoveredCareTeams: [uncovered('1'), uncovered('2')] });
    const rows = [...el.querySelectorAll('[role=list] > app-task-row[role=listitem]')];
    expect(rows).toHaveLength(2);
    expect([...rows[0].querySelectorAll('p')].at(-1)!.textContent).toBe('1');
  });

  it('names the year in the link to the year results of a branch, so that two years can be told apart', async () => {
    const waiting = (year: string) => ({
      ...{ academicYearId: year, yearNameAr: year, yearNameEn: year, branchId: 'b1' },
      ...{ groupId: 'g', groupNameAr: '', groupNameEn: '', count: 1 },
    });
    const { el } = await open({
      ...empty,
      students: {
        ...{ branches: [], grades: [], myStudents: null, teaching: [] },
        yearResultsWaiting: [waiting('2026/2027'), waiting('2025/2026')],
      },
    });
    const names = [...el.querySelectorAll('app-task-row a')].map((a) =>
      a.getAttribute('aria-label'),
    );
    expect(names).toEqual([
      expect.stringContaining('2026/2027'),
      expect.stringContaining('2025/2026'),
    ]);
  });

  it('lists the students whose care team they are on, below what needs action', async () => {
    const { student } = uncovered('1');
    const { el } = await open({
      ...empty,
      uncoveredCareTeams: [uncovered('2')],
      careTeamStudents: { items: [{ student, addedAt: '2026-03-01T08:00:00Z' }], totalCount: 7 },
    });
    const card = el.querySelector('.care-team')!;
    expect(card.textContent).toContain('home.careTeamStudents');
    expect(card.textContent).toContain('طالب');
    expect([...card.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      '/diagnosis/students/1',
      '/diagnosis/my-students',
    ]);
    const task = el.querySelector('app-task-row')!;
    expect(task.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('has no list of students for someone on no care team', async () => {
    const { el } = await open(empty);
    expect(el.textContent).not.toContain('home.careTeamStudents');
  });

  const words = (e: Element) => e.textContent!.replace(/\s+/g, ' ').trim();
  const failures = (el: Element) => [...el.querySelectorAll('[role=alert]')].map(words);
  const branch = (branchId: string) => ({
    ...{ branchId, active: 5, applicants: 0 },
    ...{ sheetsToApprove: 0, yearResultsToApprove: 0 },
  });
  const students = { grades: [], myStudents: null, teaching: [], yearResultsWaiting: [] };
  const twoBranches = { ...students, branches: [branch('b1'), branch('b2')] };

  it('never says that nothing waits when a part that makes tasks failed, nor how much', async () => {
    const { el } = await open({ ...empty, failed: ['appointmentsToDecide'] });
    expect(el.textContent).not.toContain('home.empty.tasks');
    expect(failures(el)).toEqual(['home.failed.tasks']);
    const waiting = [...el.querySelectorAll('app-kpi-tile')].at(-1)!;
    // Each in a paragraph: a screen reader reads the texts of spans beside each other as one word.
    expect([...waiting.querySelectorAll('p')].map(words)).toEqual([
      'home.kpi.waiting',
      '—',
      'home.kpi.waitingHint',
    ]);
  });

  it('never says that there are no students when these could not be read', async () => {
    const { el } = await open({ ...empty, failed: ['students'] });
    expect(el.textContent).not.toContain('home.empty.grades');
    expect(el.querySelector('app-data-table')).toBeNull();
    expect(failures(el)).toEqual(['common.loadFailed', 'home.failed.tasks']);
  });

  it.each(['overview', 'education'] as const)(
    'keeps the branches when some of their numbers could not be read: %s',
    async (part) => {
      const { el } = await open({ ...empty, students: twoBranches, failed: [part] });
      expect(el.querySelectorAll('tbody tr')).toHaveLength(2);
      expect(failures(el)[0]).toBe('home.failed.numbers');
    },
  );

  it('says that a branch has no manager only when that was read', async () => {
    const managers = async (data: Partial<HomeData>) => {
      TestBed.resetTestingModule();
      const { el } = await open({ ...empty, students: twoBranches, ...data });
      return [...el.querySelectorAll('tbody tr')].map((r) => words(r.children[2]));
    };
    const read = (id: string, managerName: string | null) => ({
      ...{ id, code: id, nameAr: id, nameEn: id, city: null, isActive: true, userCount: 3 },
      managerName,
      managerNameEn: null,
    });
    const overview = {
      ...{ branchCount: 2, activeBranchCount: 2, userCount: 6, supervision: null },
      branches: [read('b1', 'Sara'), read('b2', null)],
    };
    expect(await managers({ overview })).toEqual(['Sara', '—']);
    expect(await managers({ failed: ['overview'] })).toEqual([
      ...['audit.nameUnavailable', 'audit.nameUnavailable'],
    ]);
    // Refused, as to who manages these two branches alone: that is no failure.
    expect(await managers({ overview: null })).toEqual([
      ...['audit.nameUnavailable', 'audit.nameUnavailable'],
    ]);
  });

  it('says that the students whose care team they are on could not be read', async () => {
    const { el } = await open({ ...empty, failed: ['careTeamStudents'] });
    expect(failures(el.querySelector('.care-team')!)).toEqual(['common.loadFailed']);
  });

  it('counts the year results that wait for approval, for each branch, and opens their page', async () => {
    const waits = { ...branch('b1'), sheetsToApprove: 2, yearResultsToApprove: 3 };
    const waiting = {
      ...{ academicYearId: 'y1', yearNameAr: 'عام', yearNameEn: 'Year', branchId: 'b1' },
      ...{ groupId: 'g1', groupNameAr: 'فصل', groupNameEn: 'Class', count: 3 },
    };
    const { el } = await open({
      ...empty,
      students: {
        ...students,
        branches: [waits, branch('b2')],
        yearResultsWaiting: [waiting],
      },
    });
    const task = [...el.querySelectorAll('app-task-row')].at(-1)!;
    expect(words(task)).toContain('home.tasks.approveYearResults');
    expect(words(task.querySelector('.count')!)).toBe('3');
    expect(task.querySelector('a')!.getAttribute('href')).toBe(
      '/students/results?inBranch=b1&year=y1&group=g1',
    );
    // The table has one number for what waits in a branch: score sheets and year results.
    const cells = [...el.querySelectorAll('tbody tr')].map((r) => words(r.children[6]));
    expect(cells).toEqual(['5', '0']);
  });
});
