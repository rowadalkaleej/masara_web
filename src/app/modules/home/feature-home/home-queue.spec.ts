import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { FakeMatIconRegistry } from '@angular/material/icon/testing';
import { provideRouter } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { HomeData, MyChild } from '../data-access/models';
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
      failed: [],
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
        yearResultsWaiting: [],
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
      nextSessions: [],
      unopenedConversations: [],
      waitingConversations: 0,
      overviewBranches: [],
      reportsOfWhoLeft: [],
      failed: [],
      myStudents: [],
      uncoveredCareTeams: [],
      appointmentsToDecide: [],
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
      worthALook: [],
      careTeamStudents: {
        items: [{ student, addedAt: '2026-03-05T08:00:00Z' }],
        totalCount: 7,
      },
    };

    async function open(shown: HomeData) {
      TestBed.resetTestingModule();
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

    it('has a heading and a list for each group, whose rows have their parts apart for a screen reader', async () => {
      const el = await open(data);
      const text = (e: Element) => e.textContent.replace(/\s+/g, ' ').trim();
      const groups = [...el.querySelectorAll('[role=list]')];
      // A text beside another in the same block is read as one word with it.
      expect(groups.map((g) => text(g.previousElementSibling!))).toEqual([
        'home.groups.today',
        'home.groups.later',
      ]);
      expect(groups.map((g) => g.previousElementSibling!.tagName)).toEqual(['H3', 'H3']);
      const rows = groups.map((g) => [...g.querySelectorAll('app-task-row[role=listitem]')]);
      expect(rows.map((r) => r.length)).toEqual([2, 1]);
      expect([...rows[0][0].querySelectorAll('p')].map(text)).toEqual([
        'home.tasks.returnedSection · النطق',
        'طالب',
        'Add the hearing level',
        'home.groups.now',
      ]);
    });

    it('has each number and each student with their parts apart for a screen reader', async () => {
      const el = await open({
        ...data,
        students: { ...data.students!, myStudents: 12 },
        myStudents: [
          { ...student, gradeNameAr: 'الأول', gradeNameEn: 'First' },
        ] as unknown as HomeData['myStudents'],
      });
      const parts = (selector: string) =>
        [...el.querySelector(selector)!.querySelectorAll('p')].map((e) =>
          e.textContent.replace(/\s+/g, ' ').trim(),
        );
      expect(parts('.mini')).toEqual(['home.numbers.myStudents', '12']);
      expect(parts('.care-team a')).toEqual(['طالب', 'RA-1']);
      expect(parts('.people:not(.care-team) a')).toEqual(['طالب', 'RA-1 · الأول']);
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

    const words = (e: Element) => e.textContent!.replace(/\s+/g, ' ').trim();
    const failures = (el: Element) => [...el.querySelectorAll('[role=alert]')].map(words);

    it.each([
      'students',
      'mySections',
      'myPendingObjectives',
      'sessionsNeedingAction',
      'worthALook',
      'reportsOfWhoLeft',
      'overview',
      'appointmentsToDecide',
      'uncoveredCareTeams',
    ] as const)(
      'never says that nothing waits when a part that makes tasks failed: %s',
      async (part) => {
        const nothing = { ...data, students: null, mySections: [], myPendingObjectives: [] };
        const el = await open({ ...nothing, failed: [part] });
        expect(el.textContent).not.toContain('home.empty.tasks');
        expect(failures(el.querySelector('.s8')!)).toEqual(['home.failed.tasks']);
        expect(failures((await open(nothing)).querySelector('.s8')!)).toEqual([]);
      },
    );

    it('keeps the tasks that were read below the failure, without counting them', async () => {
      const el = await open({ ...data, failed: ['worthALook'] });
      expect(el.querySelectorAll('app-task-row')).toHaveLength(3);
      expect(el.querySelector('.count-badge')).toBeNull();
      expect(failures(el)).toEqual(['home.failed.tasks']);
    });

    it('says in their place that the students and the numbers could not be read', async () => {
      const el = await open({
        ...{ ...data, students: null, careTeamStudents: { items: [], totalCount: 0 } },
        failed: ['students', 'careTeamStudents', 'myStudents'],
      });
      expect(failures(el.querySelector('.side')!)).toEqual([
        'common.loadFailed',
        'common.loadFailed',
        'common.loadFailed',
      ]);
      expect(words(el.querySelector('.care-team h2')!)).toBe('home.careTeamStudents');
      expect(el.textContent).toContain('home.quickLook');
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
      branchNameAr: 'الرياض',
      branchNameEn: 'Riyadh',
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
      nextSessions: [],
      unopenedConversations: [],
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
      fixture.componentRef.setInput('mode', 'parent');
      await fixture.whenStable();
      return fixture.nativeElement as HTMLElement;
    }

    it('has the line "asked of you" at a child with unanswered items, which opens the questions', async () => {
      const el = await open(data);
      expect(
        [...el.querySelectorAll('.child a')].map((a) => [
          a.getAttribute('href'),
          a.textContent!.includes('home.card.questions'),
        ]),
      ).toEqual([
        ['/my-children/s1', false],
        ['/my-children/s2', false],
        ['/my-children/s2#questions', true],
      ]);
    });

    it('has one card for each child, and no line where there is nothing to say', async () => {
      const el = await open({ ...data, parentItemsToAnswer: [] });
      const cards = [...el.querySelectorAll('.child')];
      expect(cards.map((c) => c.querySelector('h3')!.textContent)).toEqual(['هدى', 'علي']);
      expect(el.querySelectorAll('.line')).toHaveLength(0);
    });

    it.each(['ar', 'en'] as const)(
      'names the branch alone for a child without a grade, in the language of the app (%s)',
      async (language) => {
        const [first] = data.children;
        const applicant = { ...first, gradeNameAr: null, gradeNameEn: null } as unknown as MyChild;
        const el = await open({ ...data, children: [applicant] });
        await TestBed.inject(LanguageService).use(language);
        await TestBed.inject(ApplicationRef).whenStable();
        expect(el.querySelector('.child .sub')!.textContent).toBe(
          { ar: 'الرياض', en: 'Riyadh' }[language],
        );
      },
    );

    it('names the grade or the branch in the other language when it has no name in this one', async () => {
      const [first] = data.children;
      const el = await open({ ...data, children: [{ ...first, gradeNameEn: null }] });
      await TestBed.inject(LanguageService).use('en');
      await TestBed.inject(ApplicationRef).whenStable();
      expect(el.querySelector('.child .sub')!.textContent).toBe('أول · Riyadh');
    });

    it('opens the conversation with something new, or the list when there are several', async () => {
      const unopened = (conversationId: string, studentId: string) => ({
        conversationId,
        studentId,
        hasNewMessage: true,
      });
      const el = await open({
        ...{ ...data, parentItemsToAnswer: [] },
        unopenedConversations: [unopened('c1', 's1'), unopened('c2', 's2'), unopened('c3', 's2')],
      });
      const lines = [...el.querySelectorAll('.child .new a')];
      expect(lines.map((a) => a.getAttribute('href'))).toEqual([
        '/conversations/c1',
        '/conversations',
      ]);
      expect(lines[0].textContent).toContain('home.card.conversations.one');
      // News, not work: it is no task.
      expect(el.querySelectorAll('app-task-row')).toHaveLength(0);
    });

    it('has the next session of a child under "this week", which opens that week and is no task', async () => {
      const next = { studentId: 's2', day: '2026-04-07', service: { ar: 'النطق', en: 'Speech' } };
      const el = await open({ ...data, parentItemsToAnswer: [], nextSessions: [next] });
      const [first, second] = el.querySelectorAll('.child');
      expect(first.querySelector('.line')).toBeNull();
      const line = second.querySelector('.week')!;
      expect(line.getAttribute('aria-label')).toBe('home.card.week');
      expect(line.querySelector('a')!.getAttribute('href')).toBe('/my-children/s2/week');
      const seen = line.querySelector('a')!.cloneNode(true) as Element;
      seen.querySelectorAll('.cdk-visually-hidden, mat-icon').forEach((e) => e.remove());
      expect(seen.textContent!.replace(/\s+/g, ' ').trim()).toMatch(/7 .+ · (Speech|النطق)$/);
      expect(el.querySelectorAll('app-task-row')).toHaveLength(0);
    });

    it('never says that there are no children when these could not be read', async () => {
      const el = await open({ ...data, children: [], failed: ['children'] });
      expect(el.textContent).not.toContain('home.empty.children');
      expect(el.textContent).not.toContain('home.empty.tasks');
      expect(el.querySelector('app-child-cards [role=alert]')!.textContent).toBe(
        'common.loadFailed',
      );
    });

    it.each([
      { part: 'parentItemsToAnswer', isTask: true },
      { part: 'activitiesToDo', isTask: true },
      { part: 'unopenedReports', isTask: true },
      { part: 'unopenedConversations', isTask: false },
      { part: 'nextSessions', isTask: false },
    ] as const)('says that a line of the cards may be missing: $part', async ({ part, isTask }) => {
      const el = await open({ ...data, parentItemsToAnswer: [], failed: [part] });
      expect(el.querySelectorAll('.child')).toHaveLength(2);
      expect(el.querySelector('app-child-cards [role=alert]')!.textContent).toBe(
        'home.failed.cards',
      );
      expect(el.textContent!.includes('home.failed.tasks')).toBe(isTask);
      expect(el.textContent!.includes('home.empty.tasks')).toBe(!isTask);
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
      const lines = [...el.querySelectorAll('.child a')];
      expect(lines.map((a) => a.getAttribute('href'))).toEqual([
        '/my-children/s1',
        '/conversations/c1',
        '/my-children/s2',
      ]);
      expect(lines[1].textContent).toContain('home.card.activities');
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
      const lines = [...el.querySelectorAll('.child a')];
      expect(lines.map((a) => a.getAttribute('href'))).toEqual([
        '/my-children/s1',
        '/my-children/s2',
        '/my-children/s2/reports/r1',
      ]);
      expect(lines[2].textContent).toContain('home.card.report');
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

    it('has one line for a report that answers a request, and two things when a message came with it', async () => {
      const report = {
        ...{ studentId: 's2', reportId: 'r1', kind: 'OnDemand' as const, isUpdated: false },
        ...{ firstDay: '2026-03-15', lastDay: '2026-06-15' },
      };
      const request = { conversationId: 'c1', studentId: 's2', hasNewMessage: false };
      const newIn = async (hasNewMessage: boolean) => {
        const el = await open({
          ...{ ...data, parentItemsToAnswer: [], unopenedReports: [report] },
          unopenedConversations: [{ ...request, hasNewMessage }],
        });
        return [...el.querySelectorAll('.child .new a')];
      };
      const [line, ...more] = await newIn(false);
      expect(more).toEqual([]);
      expect(line.getAttribute('href')).toBe('/my-children/s2/reports/r1');
      expect(line.textContent).toContain('home.card.report');

      TestBed.resetTestingModule();
      const [both] = await newIn(true);
      expect(both.getAttribute('href')).toBe('/conversations');
      expect(both.textContent).toContain('home.card.news');
    });

    it('has no line for a request with a report that the guardian opened before it was linked', async () => {
      const request = { conversationId: 'c1', studentId: 's2', hasNewMessage: false };
      const el = await open({
        ...{ ...data, parentItemsToAnswer: [], unopenedReports: [] },
        unopenedConversations: [request],
      });
      expect(el.querySelectorAll('.child .line')).toHaveLength(0);
    });

    it('says "updated" of a report that took the place of one before', async () => {
      const report = {
        ...{ studentId: 's2', reportId: 'r2', kind: 'Final' as const, isUpdated: true },
        ...{ firstDay: '2026-03-15', lastDay: '2026-06-15' },
      };
      const el = await open({ ...data, parentItemsToAnswer: [], unopenedReports: [report] });
      expect(el.querySelector('.child .new')!.textContent).toContain('home.card.updatedReport');
      const title = el.querySelector('app-task-row .title')!.textContent;
      expect(title).toContain('home.reports.readUpdated');
      expect(title).not.toContain('home.tasks.readReport');
    });

    it('asks nothing when every item has an answer', async () => {
      const el = await open({ ...data, parentItemsToAnswer: [] });
      expect(el.querySelectorAll('app-task-row')).toHaveLength(0);
      expect(el.textContent).not.toContain('home.card.questions');
    });
  });
});
