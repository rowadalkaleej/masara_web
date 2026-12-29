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
        { provide: BranchContextService, useValue: { branches: () => [] } },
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
});
