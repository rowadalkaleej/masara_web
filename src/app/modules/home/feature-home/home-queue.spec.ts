import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { HomeData } from '../data-access/models';
import { buildTasks } from '../data-access/tasks';
import { HomeQueue } from './home-queue';

describe('HomeQueue', () => {
  it.each([
    ['ar', 'بحث'],
    ['en', 'Search'],
  ])('names the button of the student search (%s)', async (language, name) => {
    TestBed.configureTestingModule({
      imports: [
        HomeQueue,
        TranslocoTestingModule.forRoot({
          langs: { ar: { common: { search: 'بحث' } }, en: { common: { search: 'Search' } } },
          translocoConfig: { availableLangs: ['ar', 'en'], defaultLang: language },
          preloadLangs: true,
        }),
      ],
      providers: [provideRouter([]), { provide: MatIconRegistry, useClass: FakeMatIconRegistry }],
    });
    const fixture = TestBed.createComponent(HomeQueue);
    fixture.componentRef.setInput('data', {
      students: null,
      education: null,
      overview: null,
      children: [],
      myStudents: [],
      careTeamStudents: { items: [], totalCount: 0 },
    });
    fixture.componentRef.setInput('tasks', []);
    await fixture.whenStable();
    const button = (fixture.nativeElement as HTMLElement).querySelector('.search button')!;
    expect(button.getAttribute('aria-label')).toBe(name);
  });

  describe('of a care team member', () => {
    const student = {
      id: 's1',
      studentNumber: 'RA-1',
      fullNameAr: 'طالب',
      fullNameEn: 'Student',
      status: 'Active',
      branchId: 'b1',
    };
    const data: HomeData = {
      students: {
        branches: [],
        grades: [],
        myStudents: null,
        teaching: [
          {
            branchId: 'b1',
            groupId: 'g1',
            groupNameAr: 'أ',
            groupNameEn: 'A',
            gradeId: 'gr',
            gradeSubjectId: 'm',
            subjectNameAr: 'رياضيات',
            subjectNameEn: 'Math',
            termId: 't',
            termEndDate: '2999-01-20',
            students: 7,
            entered: 3,
          },
        ],
      },
      education: null,
      overview: null,
      children: [],
      parentItemsToAnswer: [],
      activitiesToDo: [],
      unopenedReports: [],
      reportsToPublish: [],
      myStudents: [],
      uncoveredCareTeams: [],
      mySections: [
        {
          sectionId: 'sec1',
          educationalDiagnosisId: 'e1',
          discipline: { id: 'd1', code: 'SPEECH', nameAr: 'النطق', nameEn: 'Speech' },
          student,
          state: 'Returned',
          returnReason: 'Add the hearing level',
          since: '2026-03-05T08:00:00Z',
        },
      ],
      myPendingObjectives: [
        {
          objectiveId: 'o1',
          iepId: 'i1',
          performance: { ar: 'يقرأ أسماء أصدقائه', en: null },
          student,
          state: 'Rejected',
          rejectReason: 'Say how many',
          rejectCode: null,
          since: '2026-03-06T08:00:00Z',
        },
      ],
      classAccommodations: [],
      sessionStudents: 0,
      sessionsNeedingAction: { items: [], totalCount: 0 },
      careTeamStudents: {
        items: [{ student, addedAt: '2026-03-05T08:00:00Z' }],
        totalCount: 7,
      },
    };

    async function open(shown: HomeData) {
      TestBed.configureTestingModule({
        imports: [
          HomeQueue,
          TranslocoTestingModule.forRoot({
            langs: { en: {} },
            translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          }),
        ],
        providers: [provideRouter([]), { provide: MatIconRegistry, useClass: FakeMatIconRegistry }],
      });
      const fixture = TestBed.createComponent(HomeQueue);
      fixture.componentRef.setInput('data', shown);
      fixture.componentRef.setInput('tasks', buildTasks(shown, new Map()));
      await fixture.whenStable();
      return fixture.nativeElement as HTMLElement;
    }

    it('has the section to fill and the rejected objective beside the school tasks, each with its reason', async () => {
      const el = await open(data);
      const lines = [...el.querySelectorAll('app-task-row')];
      expect(lines.map((l) => l.querySelector('a')!.getAttribute('href'))).toEqual([
        '/diagnosis/sections/sec1',
        '/iep/ieps/i1#objective-o1',
        '/students/scores',
      ]);
      expect(lines[0].textContent).toContain('النطق');
      expect(lines[0].textContent).toContain('طالب');
      expect(lines[0].textContent).toContain('Add the hearing level');
      expect(lines[1].textContent).toContain('يقرأ أسماء أصدقائه');
      expect(lines[1].textContent).toContain('Say how many');
    });

    it('has the students whose care team they are on, and a link to all of them', async () => {
      const el = await open(data);
      const links = [...el.querySelectorAll('.care-team a')];
      expect(links.map((a) => a.getAttribute('href'))).toEqual([
        '/diagnosis/students/s1',
        '/diagnosis/my-students',
      ]);
      expect(links[0].textContent).toContain('طالب');
      expect(links[0].textContent).toContain('RA-1');
    });

    it('has no such list for who is on no care team', async () => {
      const el = await open({ ...data, careTeamStudents: { items: [], totalCount: 0 } });
      expect(el.querySelector('.care-team')).toBeNull();
    });
  });

  describe('of a guardian', () => {
    const child = {
      studentId: 's1',
      fullNameAr: 'هدى',
      fullNameEn: 'Huda',
      studentNumber: 'RA-1',
      branchName: 'الرياض',
      gradeNameAr: 'أول',
      gradeNameEn: 'First',
      groupNameAr: null,
      groupNameEn: null,
    };
    const data: HomeData = {
      students: null,
      education: null,
      overview: null,
      children: [child, { ...child, studentId: 's2', fullNameAr: 'علي', fullNameEn: 'Ali' }],
      parentItemsToAnswer: [{ studentId: 's2', itemCount: 3 }],
      activitiesToDo: [],
      unopenedReports: [],
      reportsToPublish: [],
      myStudents: [],
      uncoveredCareTeams: [],
      mySections: [],
      myPendingObjectives: [],
      classAccommodations: [],
      sessionStudents: 0,
      sessionsNeedingAction: { items: [], totalCount: 0 },
      careTeamStudents: { items: [], totalCount: 0 },
    };

    async function open(shown: HomeData) {
      TestBed.configureTestingModule({
        imports: [
          HomeQueue,
          TranslocoTestingModule.forRoot({
            langs: { en: {} },
            translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          }),
        ],
        providers: [provideRouter([]), { provide: MatIconRegistry, useClass: FakeMatIconRegistry }],
      });
      const fixture = TestBed.createComponent(HomeQueue);
      fixture.componentRef.setInput('data', shown);
      fixture.componentRef.setInput('tasks', buildTasks(shown, new Map()));
      fixture.componentRef.setInput('parent', true);
      await fixture.whenStable();
      return fixture.nativeElement as HTMLElement;
    }

    it('has the line "asked of you" at a child with unanswered items, which opens the questions', async () => {
      const el = await open(data);
      expect(
        [...el.querySelectorAll('.people a')].map((a) => [
          a.getAttribute('href'),
          a.textContent!.includes('home.askedOfYou'),
        ]),
      ).toEqual([
        ['/my-children/s1', false],
        ['/my-children/s2', false],
        ['/my-children/s2#questions', true],
      ]);
    });

    it('has the questions among what needs them', async () => {
      const el = await open(data);
      const lines = [...el.querySelectorAll('app-task-row')];
      expect(lines.map((l) => l.querySelector('a')!.getAttribute('href'))).toEqual([
        '/my-children/s2#questions',
      ]);
      expect(lines[0].textContent).toContain('home.tasks.answerQuestions');
      expect(lines[0].textContent).toContain('علي');
    });

    it('has a line at the child, and a task, for each activity request with something left to do', async () => {
      const request = { conversationId: 'c1', studentId: 's1', title: 'This week', count: 2 };
      const el = await open({ ...data, parentItemsToAnswer: [], activitiesToDo: [request] });
      const lines = [...el.querySelectorAll('.people a')];
      expect(lines.map((a) => a.getAttribute('href'))).toEqual([
        '/my-children/s1',
        '/conversations/c1',
        '/my-children/s2',
      ]);
      expect(lines[1].textContent).toContain('home.askedActivities');
      const task = el.querySelector('app-task-row')!;
      expect(task.textContent).toContain('home.tasks.doActivities');
      expect(task.querySelector('a')!.getAttribute('href')).toBe('/conversations/c1');
    });

    it('has a line "new for you" at the child, and a task, for each report that is not opened', async () => {
      const report = {
        ...{ studentId: 's2', reportId: 'r1', kind: 'OnDemand' as const, isUpdated: false },
        ...{ firstDay: '2026-03-15', lastDay: '2026-06-15' },
      };
      const el = await open({ ...data, parentItemsToAnswer: [], unopenedReports: [report] });
      const lines = [...el.querySelectorAll('.people a')];
      expect(lines.map((a) => a.getAttribute('href'))).toEqual([
        '/my-children/s1',
        '/my-children/s2',
        '/my-children/s2/reports/r1',
      ]);
      expect(lines[2].textContent).toContain('home.newReport');
      // Two of them are told apart by their period.
      const seen = lines[2].cloneNode(true) as Element;
      seen.querySelectorAll('.cdk-visually-hidden').forEach((e) => e.remove());
      expect(seen.textContent).toMatch(/15\/03\/2026 – 15\/06\/2026/);
      const task = el.querySelector('app-task-row')!;
      expect(task.textContent).toContain('home.tasks.readReport');
      expect(task.querySelector('.detail')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
        '15/03/2026 – 15/06/2026',
      );
      expect(task.querySelector('a')!.getAttribute('href')).toBe('/my-children/s2/reports/r1');
    });

    it('says "updated" of a report that took the place of one before', async () => {
      const report = {
        ...{ studentId: 's2', reportId: 'r2', kind: 'Final' as const, isUpdated: true },
        ...{ firstDay: '2026-03-15', lastDay: '2026-06-15' },
      };
      const el = await open({ ...data, parentItemsToAnswer: [], unopenedReports: [report] });
      expect(el.querySelector('.people .asked')!.textContent).toContain('home.updatedReport');
      const title = el.querySelector('app-task-row .title')!.textContent;
      expect(title).toContain('home.reports.readUpdated');
      expect(title).not.toContain('home.tasks.readReport');
    });

    it('says of each report to publish what kind it is, and that it updates another', async () => {
      const report = {
        ...{ reportId: 'r1', student: { id: 's1', fullNameAr: 'ريم', fullNameEn: 'Reem' } },
        ...{ firstDay: '2026-03-15', lastDay: '2026-06-15', versionNumber: 1, term: null },
      };
      const term = { name: { ar: 'الفصل الأول', en: 'First term' } };
      const el = await open({
        ...{ ...data, parentItemsToAnswer: [] },
        reportsToPublish: [
          { ...report, kind: 'Term', term },
          { ...report, kind: 'Final', versionNumber: 2 },
          { ...report, kind: 'OnDemand' },
        ],
      });
      const text = (e: Element | null) => e!.textContent!.replace(/\s+/g, ' ').trim();
      const rows = [...el.querySelectorAll('app-task-row')];
      expect(
        rows.map((r) => [text(r.querySelector('.title')), text(r.querySelector('.detail'))]),
      ).toEqual([
        ['home.reports.toPublish.Term · ريم', 'الفصل الأول · 15/03/2026 – 15/06/2026'],
        [
          'home.reports.toPublish.Final · ريم',
          'home.notes.updatedVersion · 15/03/2026 – 15/06/2026',
        ],
        ['home.tasks.publishReport · ريم', '15/03/2026 – 15/06/2026'],
      ]);
    });

    it('asks nothing when every item has an answer', async () => {
      const el = await open({ ...data, parentItemsToAnswer: [] });
      expect(el.querySelectorAll('app-task-row')).toHaveLength(0);
      expect(el.textContent).not.toContain('home.askedOfYou');
    });
  });
});
