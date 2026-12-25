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

describe("the Branch Manager's dashboard", () => {
  it('has a line for each care team that misses a required specialization, opening that care team', async () => {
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
    // Two students can have the same name.
    const data: HomeData = {
      students: null,
      education: null,
      overview: null,
      children: [],
      parentItemsToAnswer: [],
      myStudents: [],
      uncoveredCareTeams: [uncovered('1'), uncovered('2')],
      mySections: [],
      careTeamStudents: { items: [], totalCount: 0 },
    };
    const fixture = TestBed.createComponent(HomeDashboard);
    fixture.componentRef.setInput('data', data);
    fixture.componentRef.setInput('branchNames', new Map());
    fixture.componentRef.setInput('tasks', buildTasks(data, new Map()));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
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
});
