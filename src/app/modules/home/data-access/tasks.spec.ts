import { joinNames } from '@shared';
import { HomeData, OrganizationOverview } from './models';
import { buildTasks, groupTasks, HomeTask, isoDay, summarizeTasks } from './tasks';

const empty = (): HomeData => ({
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
});

const names = new Map([['b1', { ar: 'الرياض', en: 'Riyadh' }]]);

const task = (due: string | null, kind: HomeTask['kind'] = 'enterMarks'): HomeTask => ({
  kind,
  about: { ar: due ?? 'x', en: due ?? 'x' },
  detail: { ar: '', en: '' },
  due,
  count: 1,
  tone: 'gold',
  link: ['/x'],
});

describe('home tasks', () => {
  it('builds nothing from empty parts', () => {
    expect(buildTasks(empty(), names)).toEqual([]);
  });

  it('has a task for each report to publish about a student who left', () => {
    const report = {
      reportId: 'r1',
      term: null,
      versionNumber: 2,
      student: { fullNameAr: 'ريم', fullNameEn: 'Reem' },
    };
    const period = { firstDay: '2026-03-15', lastDay: '2026-06-15' };
    const [task] = buildTasks({ ...empty(), reportsOfWhoLeft: [{ ...report, ...period }] }, names);
    expect(task).toMatchObject({
      ...{ kind: 'publishReport', about: { en: 'Reem' }, link: ['/iep/reports', 'r1'] },
      ...{
        period: { from: '2026-03-15', to: '2026-06-15' },
        note: { key: 'home.notes.updatedVersion' },
      },
    });
  });

  it('has a task for each appointment that waits, and one with their number in the summary', () => {
    const waits = (ar: string, en: string | null) => ({
      user: { fullName: ar, fullNameEn: en },
      branch: { nameAr: 'الرياض', nameEn: 'Riyadh' },
    });
    const appointmentsToDecide = [waits('هدى', 'Huda'), waits('عمر', null)];
    const tasks = buildTasks({ ...empty(), appointmentsToDecide }, names);
    expect(tasks.map((t) => [t.kind, t.about.en, t.detail.en, t.tone, t.link])).toEqual([
      ['decideAppointment', 'Huda', 'Riyadh', 'gold', ['/identity/supervisor-appointments']],
      ['decideAppointment', 'عمر', 'Riyadh', 'gold', ['/identity/supervisor-appointments']],
    ]);
    expect(summarizeTasks(tasks)).toMatchObject([
      {
        count: 2,
        about: { ar: joinNames(['هدى', 'عمر'], '، ') },
        link: ['/identity/supervisor-appointments'],
      },
    ]);
  });

  it('has a task for each session to finish, and one line for those that are left', () => {
    const student = { fullNameAr: 'ريم', fullNameEn: 'Reem' };
    const waiting = (id: string, status: 'Planned' | 'Draft' | 'Incomplete', number: number) => ({
      student,
      session: {
        ...{ id, status, number, total: 24 },
        service: { nameAr: 'علاج النطق', nameEn: 'Speech therapy' },
      },
    });
    const sessionsNeedingAction = {
      // One that was recorded can have a number above the total.
      items: [
        waiting('x2', 'Planned', 2),
        waiting('x4', 'Draft', 4),
        waiting('x30', 'Incomplete', 30),
      ],
      totalCount: 10,
    };
    const tasks = buildTasks({ ...empty(), sessionsNeedingAction }, names);
    expect(tasks.map((t) => [t.kind, t.link, t.note])).toEqual([
      [
        'recordSession',
        ['/iep/sessions', 'x2'],
        { key: 'home.notes.session', params: { number: 2, total: 24 } },
      ],
      [
        'finishSession',
        ['/iep/sessions', 'x4'],
        { key: 'home.notes.session', params: { number: 4, total: 24 } },
      ],
      [
        'completeSession',
        ['/iep/sessions', 'x30'],
        { key: 'home.notes.sessionAlone', params: { number: 30 } },
      ],
      ['moreSessions', ['/iep/sessions'], { key: 'home.notes.moreSessions', params: { n: 7 } }],
    ]);
    expect(tasks[0].about.en).toBe('Reem');
    expect(tasks[0].detail.ar).toBe('علاج النطق');
    // Each opens a page of its own, so none is counted together with others.
    expect(summarizeTasks(tasks)).toEqual(tasks);
  });

  it('has a task for each objective that waits, by the kinds that it knows, also in the summary', () => {
    const waits = (kind: string, subjectId: string) => ({
      ...{ kind, subjectId, iepId: 'i1', branchId: 'b1', since: '2026-04-06' },
      student: { fullNameAr: 'ريم', fullNameEn: null },
      objective: { ar: null, en: 'Looks up' },
    });
    const worthALook = [
      waits('NoSession', 'o1'),
      waits('NoSession', 'o2'),
      waits('RuleMet', 'o3'),
      waits('SomethingLater', 'o4'),
    ];
    const tasks = buildTasks({ ...empty(), worthALook }, names);
    expect(tasks.map((t) => [t.kind, t.about.ar, t.detail.en, t.fragment])).toEqual([
      ['objectiveWithoutSession', 'Looks up', 'ريم', 'objective-o1'],
      ['objectiveWithoutSession', 'Looks up', 'ريم', 'objective-o2'],
    ]);
    // Each opens an objective of its own.
    expect(summarizeTasks(tasks)).toEqual(tasks);
  });

  it('lists only sheets with marks left, with the number left', () => {
    const data = empty();
    data.students = {
      branches: [],
      grades: [],
      myStudents: 3,
      yearResultsWaiting: [],
      teaching: [
        {
          branchId: 'b1',
          groupId: 'g1',
          groupNameAr: 'أ',
          groupNameEn: 'A',
          gradeId: 'gr',
          gradeSubjectId: 's1',
          subjectNameAr: 'رياضيات',
          subjectNameEn: 'Math',
          termId: 't',
          termEndDate: '2027-01-20',
          students: 7,
          entered: 3,
        },
        {
          branchId: 'b1',
          groupId: 'g1',
          groupNameAr: 'أ',
          groupNameEn: 'A',
          gradeId: 'gr',
          gradeSubjectId: 's2',
          subjectNameAr: 'علوم',
          subjectNameEn: 'Science',
          termId: 't',
          termEndDate: '2027-01-20',
          students: 7,
          entered: 7,
        },
      ],
    };
    const tasks = buildTasks(data, names);
    expect(tasks).toHaveLength(1);
    expect(tasks[0].kind).toBe('enterMarks');
    expect(tasks[0].about.en).toBe('Math');
    expect(tasks[0].note).toEqual({ key: 'home.notes.left', params: { left: 4, total: 7 } });
    expect(tasks[0].due).toBe('2027-01-20');
  });

  it('turns approvals and branches into tasks', () => {
    const data = empty();
    data.students = {
      branches: [
        {
          branchId: 'b1',
          active: 10,
          applicants: 1,
          sheetsToApprove: 2,
          yearResultsToApprove: null,
        },
      ],
      grades: [],
      myStudents: null,
      teaching: [],
      yearResultsWaiting: [],
    };
    data.overview = {
      branchCount: 1,
      activeBranchCount: 1,
      userCount: 1,
      branches: [
        {
          id: 'b1',
          code: 'RYD',
          nameAr: 'الرياض',
          nameEn: 'Riyadh',
          city: null,
          isActive: true,
          managerName: null,
          managerNameEn: null,
          userCount: 1,
        },
      ],
      supervision: null,
    };

    const kinds = buildTasks(data, names).map((t) => [t.kind, t.tone]);
    expect(kinds).toEqual([
      ['approveSheets', 'gold'],
      ['branchWithoutManager', 'red'],
    ]);
  });

  describe('about year results to approve', () => {
    const waiting = (branchId: string, year: string, group: string, count: number) => ({
      ...{ academicYearId: `y${year}`, yearNameAr: `عام ${year}`, yearNameEn: `Year ${year}` },
      ...{ branchId, groupId: group, groupNameAr: 'فصل', groupNameEn: 'Class', count },
    });
    const tasksOf = (...yearResultsWaiting: ReturnType<typeof waiting>[]) => {
      const data = empty();
      data.students = {
        ...{ grades: [], myStudents: null, teaching: [], yearResultsWaiting },
        branches: ['b1', 'b2'].map((branchId) => ({
          ...{ branchId, active: 10, applicants: 0, sheetsToApprove: null },
          yearResultsToApprove: 9,
        })),
      };
      return buildTasks(data, names);
    };

    it('has one for each branch and year, which opens the first group where one waits', () => {
      const tasks = tasksOf(
        waiting('b1', '2026', 'g1', 2),
        waiting('b1', '2026', 'g2', 3),
        waiting('b2', '2026', 'g3', 1),
        waiting('b1', '2025', 'g4', 4),
      );
      expect(tasks).toHaveLength(3);
      expect(tasks[0]).toEqual({
        kind: 'approveYearResults',
        about: { ar: 'الرياض', en: 'Riyadh' },
        detail: { ar: 'عام 2026', en: 'Year 2026' },
        note: { key: 'home.notes.yearResults', params: { n: 5 } },
        due: null,
        count: 5,
        tone: 'gold',
        link: ['/students/results'],
        queryParams: { inBranch: 'b1', year: 'y2026', group: 'g1' },
      });
      expect(tasks.slice(1).map((t) => [t.count, t.queryParams])).toEqual([
        [1, { inBranch: 'b2', year: 'y2026', group: 'g3' }],
        [4, { inBranch: 'b1', year: 'y2025', group: 'g4' }],
      ]);
    });

    it('has none when no result waits', () => {
      expect(tasksOf()).toEqual([]);
    });

    it('keeps a row for each on the dashboard, because each opens another list', () => {
      const tasks = tasksOf(waiting('b1', '2026', 'g1', 2), waiting('b1', '2025', 'g4', 4));
      expect(summarizeTasks(tasks)).toEqual(tasks);
    });
  });

  describe('about the supervisors who are missing', () => {
    const branch = (id: string, nameEn: string, isActive = true) => ({
      ...{ id, code: id.toUpperCase(), nameAr: `${nameEn} ar`, nameEn, isActive },
      ...{ city: null, managerName: 'Sara', managerNameEn: null, userCount: 1 },
    });
    const withSupervision = (supervision: OrganizationOverview['supervision']) => {
      const data = empty();
      data.overview = {
        ...{ branchCount: 3, activeBranchCount: 2, userCount: 3 },
        branches: [branch('ruh', 'Riyadh'), branch('jed', 'Jeddah'), branch('old', 'Old', false)],
        supervision,
      };
      return summarizeTasks(buildTasks(data, names));
    };

    it('gives each branch without a Supervisor its own line, which opens the users in that branch', () => {
      const lines = withSupervision({
        hasHeadSupervisor: true,
        branchIdsWithoutSupervisor: ['jed', 'ruh'],
        branchIdsWithWaitingAppointment: ['jed'],
      });
      expect(lines.map((t) => [t.kind, t.about.en, t.link, t.queryParams])).toEqual([
        ['branchWithoutSupervisor', 'Riyadh', ['/identity/users'], { inBranch: 'ruh' }],
        ['branchWithoutSupervisor', 'Jeddah', ['/identity/users'], { inBranch: 'jed' }],
      ]);
    });

    it('says where an appointment waits, and offers to appoint where none does', () => {
      const [riyadh, jeddah] = withSupervision({
        hasHeadSupervisor: true,
        branchIdsWithoutSupervisor: ['jed', 'ruh'],
        branchIdsWithWaitingAppointment: ['jed'],
      });
      expect([riyadh.note, riyadh.actionKey]).toEqual([undefined, undefined]);
      expect([jeddah.note?.key, jeddah.actionKey]).toEqual([
        ...['home.notes.appointmentWaits', 'home.actions.openUsers'],
      ]);
    });

    it('says once that there is no Head Supervisor', () => {
      const lines = withSupervision({
        hasHeadSupervisor: false,
        branchIdsWithoutSupervisor: [],
        branchIdsWithWaitingAppointment: [],
      });
      expect(lines.map((t) => [t.kind, t.link])).toEqual([
        ['noHeadSupervisor', ['/identity/users']],
      ]);
    });

    it('says nothing when all are appointed, or to whom the API does not tell it', () => {
      expect(
        withSupervision({
          hasHeadSupervisor: true,
          branchIdsWithoutSupervisor: [],
          branchIdsWithWaitingAppointment: [],
        }),
      ).toEqual([]);
      expect(withSupervision(null)).toEqual([]);
    });
  });

  it('gives each care team that misses a required specialization its own line, with no diagnosis named', () => {
    const missing = (id: string, name: string, missingCount: number) => ({
      student: {
        id,
        studentNumber: `RA-${id}`,
        fullNameAr: `${name} ar`,
        fullNameEn: name,
        status: 'Active',
        branchId: 'b1',
      },
      missingCount,
    });
    const data = empty();
    data.uncoveredCareTeams = [missing('1', 'Huda', 2), missing('2', 'Ali', 1)];
    const lines = summarizeTasks(buildTasks(data, names));
    expect(lines).toEqual([
      {
        kind: 'uncoveredCareTeam',
        about: { ar: 'Huda ar', en: 'Huda' },
        detail: { ar: 'RA-1', en: 'RA-1' },
        note: { key: 'home.notes.uncovered', params: { n: 2 } },
        due: null,
        count: 2,
        tone: 'gold',
        link: ['/diagnosis/students', '1'],
      },
      {
        kind: 'uncoveredCareTeam',
        about: { ar: 'Ali ar', en: 'Ali' },
        detail: { ar: 'RA-2', en: 'RA-2' },
        note: { key: 'home.notes.uncovered', params: { n: 1 } },
        due: null,
        count: 1,
        tone: 'gold',
        link: ['/diagnosis/students', '2'],
      },
    ]);
  });

  it('gives each section to fill its own line, a returned one first with its reason', () => {
    const waiting = (
      sectionId: string,
      state: 'Open' | 'Returned',
      returnReason: string | null,
    ) => ({
      sectionId,
      educationalDiagnosisId: 'e1',
      discipline: { id: 'd1', code: 'SPEECH', nameAr: 'النطق', nameEn: 'Speech' },
      student: {
        id: 's1',
        studentNumber: 'RA-1',
        fullNameAr: 'طالب',
        fullNameEn: 'Student',
        status: 'Active',
        branchId: 'b1',
      },
      state,
      returnReason,
      since: '2026-03-05T08:00:00Z',
    });
    const data = empty();
    data.uncoveredCareTeams = [{ student: waiting('x', 'Open', null).student, missingCount: 1 }];
    data.mySections = [
      waiting('sec1', 'Returned', 'Add the hearing level'),
      waiting('sec2', 'Open', null),
      waiting('sec3', 'Open', null),
    ];
    const lines = summarizeTasks(buildTasks(data, names));
    expect(lines.map((l) => [l.kind, l.link, l.reason])).toEqual([
      ['returnedSection', ['/diagnosis/sections', 'sec1'], 'Add the hearing level'],
      ['fillSection', ['/diagnosis/sections', 'sec2'], undefined],
      ['fillSection', ['/diagnosis/sections', 'sec3'], undefined],
      ['uncoveredCareTeam', ['/diagnosis/students', 's1'], undefined],
    ]);
    expect(lines[0]).toMatchObject({
      about: { ar: 'النطق', en: 'Speech' },
      detail: { ar: 'طالب', en: 'Student' },
      due: null,
      tone: 'red',
    });
    expect(groupTasks(buildTasks(data, names), new Date())[0].tasks[0].kind).toBe(
      'returnedSection',
    );
  });

  it('gives each rejected objective its own line after the sections, with its reason, and leads to it', () => {
    const rejected = (
      objectiveId: string,
      performance: { ar: string | null; en: string | null },
    ) => ({
      objectiveId,
      iepId: 'i1',
      performance,
      student: { id: 's1', studentNumber: 'RA-1', fullNameAr: 'طالب', fullNameEn: 'Student' },
      state: 'Rejected' as const,
      rejectReason: 'Say how many' as string | null,
      rejectCode: null as 'IepEnded' | null,
      since: '2026-03-05T08:00:00Z',
    });
    const data = empty();
    data.myPendingObjectives = [
      rejected('o1', { ar: null, en: 'Reads names' }),
      rejected('o2', { ar: 'يعد', en: 'Counts' }),
    ];
    const lines = summarizeTasks(buildTasks(data, names));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toEqual({
      kind: 'rejectedObjective',
      about: { ar: 'Reads names', en: 'Reads names' },
      detail: { ar: 'طالب', en: 'Student' },
      reason: 'Say how many',
      due: null,
      count: 1,
      tone: 'red',
      link: ['/iep/ieps', 'i1'],
      fragment: 'objective-o1',
    });
    expect(lines[1].about).toEqual({ ar: 'يعد', en: 'Counts' });

    data.myPendingObjectives = [
      {
        ...rejected('o3', { ar: null, en: 'Draws' }),
        rejectReason: null,
        rejectCode: 'IepEnded',
      },
    ];
    expect(buildTasks(data, names)[0]).toMatchObject({
      reason: undefined,
      reasonKey: 'home.rejectCodes.IepEnded',
    });
  });

  it('asks a guardian to answer the questions of the school, per child, with no diagnosis named', () => {
    const child = (studentId: string, name: string) => ({
      studentId,
      fullNameAr: `${name} ar`,
      fullNameEn: name,
      studentNumber: `RA-${studentId}`,
      branchNameAr: null,
      branchNameEn: null,
      gradeNameAr: null,
      gradeNameEn: null,
      groupNameAr: null,
      groupNameEn: null,
    });
    const data = empty();
    data.children = [child('s1', 'Huda'), child('s2', 'Ali')];
    data.parentItemsToAnswer = [{ studentId: 's2', itemCount: 3 }];
    expect(buildTasks(data, names)).toEqual([
      {
        kind: 'answerQuestions',
        about: { ar: 'Ali ar', en: 'Ali' },
        detail: { ar: '', en: '' },
        note: { key: 'home.notes.questions', params: { n: 3 } },
        due: null,
        count: 3,
        tone: 'gold',
        link: ['/my-children', 's2'],
        fragment: 'questions',
      },
    ]);
  });

  it('groups by late, today, this week and later, and marks late ones red', () => {
    const today = new Date(2026, 11, 10);
    expect(isoDay(today)).toBe('2026-12-10');
    const groups = groupTasks(
      [task('2027-02-01'), task('2026-12-12'), task(null), task('2026-12-01'), task('2026-12-10')],
      today,
    );
    expect(groups.map((g) => [g.key, g.tasks.length])).toEqual([
      ['late', 1],
      ['today', 2],
      ['week', 1],
      ['later', 1],
    ]);
    expect(groups[0].tasks[0].tone).toBe('red');
  });

  it('summarizes several tasks of one kind into one row with the total', () => {
    const rows = summarizeTasks([
      { ...task(null, 'branchWithoutManager'), about: { ar: 'أ', en: 'A' } },
      { ...task(null, 'branchWithoutManager'), about: { ar: 'ب', en: 'B' } },
      { ...task(null, 'branchWithoutManager'), about: { ar: 'ج', en: 'C' } },
      task(null, 'enterMarks'),
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0].count).toBe(3);
    expect(rows[0].about.en).toBe(`${joinNames(['A', 'B'], ', ')} +1`);
    expect(rows[0].link).toEqual(['/organization/branches']);
    expect(rows[1].kind).toBe('enterMarks');
  });
});
