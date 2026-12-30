import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { APP_CONFIG, AuthService, BranchContextService } from '@core';
import { HomeApi } from './home.api';
import { CatalogWork, HomeData } from './models';

const UNCOVERED = '/api/v1/diagnosis/care-team/uncovered';
const APPOINTMENTS = '/api/v1/identity/supervisor-appointments';
const SECTIONS = '/api/v1/diagnosis/sections/mine';
const PENDING = '/api/v1/iep/pending-objectives/mine';
const STUDENTS = '/api/v1/diagnosis/care-team/my-students?page=1&pageSize=5';
const CLASSES = '/api/v1/iep/accommodations/mine';
const SESSIONS = '/api/v1/iep/sessions/mine?page=1&pageSize=1';
const NEEDING_ACTION = '/api/v1/iep/sessions/mine/needing-action?page=1&pageSize=5';
const ATTENTION = '/api/v1/iep/attention-list/mine';
const WAITING = '/api/v1/conversations/branches/b1/inbox/waiting';
const BRANCHES = '/api/v1/iep/overview/branches';
const OF_WHO_LEFT = '/api/v1/iep/overview/reports-of-who-left';
const line = {
  student: {
    id: 's1',
    studentNumber: 'RA-1',
    fullNameAr: 'طالب',
    fullNameEn: 'Student',
    status: 'Active',
    branchId: 'b1',
  },
  missingCount: 2,
};

describe('the parts of the staff home', () => {
  let answerAction: (asked: TestRequest) => void;
  let answerAttention: (asked: TestRequest) => void;
  let answerAppointments: (asked: TestRequest) => void;
  beforeEach(() => {
    answerAppointments = (asked) => asked.flush([]);
    answerAttention = (asked) => asked.flush({ waitsForDecision: [], worthALook: [] });
    answerAction = (asked) => asked.flush({ items: [], totalCount: 0 });
  });

  /** Of someone without sessions, when they can be on a care team. */
  const setUp = (...systemKeys: string[]) =>
    setUpWith((asked) => asked.flush({ items: [], totalCount: 0 }), ...systemKeys);

  function setUpWith(answerSessions: (asked: TestRequest) => void, ...systemKeys: string[]) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: AuthService, useValue: { hasPermission: () => false } },
      ],
    });
    TestBed.inject(BranchContextService).replace({
      userId: 'u1',
      branches: [
        {
          id: 'b1',
          code: 'b1',
          nameAr: '',
          nameEn: '',
          isActive: true,
          roles: systemKeys.map((systemKey) => ({
            id: systemKey,
            nameAr: '',
            nameEn: '',
            systemKey,
          })),
        },
      ],
      activeBranchId: 'b1',
    });
    const http = TestBed.inject(HttpTestingController);
    let data: HomeData | undefined;
    TestBed.inject(HomeApi)
      .staff()
      .subscribe((d) => (data = d));
    http.expectOne('/api/v1/students/home').flush(null);
    http.expectOne('/api/v1/education/home').flush(null);
    if (systemKeys.some((key) => ['teacher', 'specialist'].includes(key))) {
      answerSessions(http.expectOne(SESSIONS));
      answerAction(http.expectOne(NEEDING_ACTION));
      answerAttention(http.expectOne(ATTENTION));
    } else {
      http.expectNone(ATTENTION);
      http.expectNone(SESSIONS);
      http.expectNone(NEEDING_ACTION);
    }
    if (systemKeys.some((key) => /supervisor|branch_manager/.test(key))) {
      http.expectOne(BRANCHES).flush([]);
    } else {
      http.expectNone(BRANCHES);
    }
    if (systemKeys.includes('branch_manager')) answerAppointments(http.expectOne(APPOINTMENTS));
    else http.expectNone(APPOINTMENTS);
    return { http, data: () => data };
  }

  it('have the appointments that wait for a Branch Manager, and nobody else asks for them', () => {
    const appointment = {
      user: { fullName: 'هدى', fullNameEn: 'Huda' },
      branch: { nameAr: 'الرياض', nameEn: 'Riyadh' },
    };
    answerAppointments = (asked) => asked.flush([appointment]);
    const { http, data } = setUp('branch_manager');
    http.expectOne(UNCOVERED).flush([]);
    expect(data()!.appointmentsToDecide).toEqual([appointment]);
  });

  it('show without the appointments when those could not be read', () => {
    answerAppointments = (asked) => asked.flush(null, { status: 503, statusText: 'Unavailable' });
    const { http, data } = setUp('branch_manager');
    http.expectOne(UNCOVERED).flush([]);
    expect(data()!.appointmentsToDecide).toEqual([]);
  });

  it('have the care teams that miss a required specialization, for a Branch Manager', () => {
    const { http, data } = setUp('branch_manager');
    http.expectOne(UNCOVERED).flush([line]);
    expect(data()!.uncoveredCareTeams).toEqual([line]);
  });

  it('do not ask for the care teams for anyone else', () => {
    const { http, data } = setUp('teacher');
    http.expectNone(UNCOVERED);
    http.expectOne(CLASSES).flush([]);
    http.expectOne(SECTIONS).flush([]);
    http.expectOne(PENDING).flush([]);
    http.expectOne(STUDENTS).flush({ items: [], page: 1, pageSize: 5, totalCount: 0 });
    expect(data()!.uncoveredCareTeams).toEqual([]);
  });

  it('show without the care teams when those could not be read', () => {
    const { http, data } = setUp('branch_manager');
    http.expectOne(UNCOVERED).flush(null, { status: 503, statusText: 'Unavailable' });
    expect(data()!.uncoveredCareTeams).toEqual([]);
  });

  it.each(['teacher', 'specialist'])(
    'have the sections to fill and the care team students of a %s',
    (role) => {
      const { http, data } = setUp(role);
      const section = {
        sectionId: 'sec1',
        educationalDiagnosisId: 'e1',
        discipline: { id: 'd1', code: 'SPEECH', nameAr: 'النطق', nameEn: 'Speech' },
        student: line.student,
        state: 'Open',
        returnReason: null,
        since: '2026-03-05T08:00:00Z',
      };
      const member = { student: line.student, addedAt: '2026-03-05T08:00:00Z' };
      if (role === 'teacher') http.expectOne(CLASSES).flush([]);
      http.expectOne(SECTIONS).flush([section]);
      http.expectOne(PENDING).flush([]);
      http.expectOne(STUDENTS).flush({ items: [member], page: 1, pageSize: 5, totalCount: 7 });
      expect(data()!.mySections).toEqual([section]);
      expect(data()!.careTeamStudents).toMatchObject({ items: [member], totalCount: 7 });
    },
  );

  it('do not ask for sections or care team students for who can be on no care team', () => {
    const { http, data } = setUp('branch_manager');
    http.expectNone(SECTIONS);
    http.expectNone(STUDENTS);
    http.expectNone(PENDING);
    http.expectOne(UNCOVERED).flush([]);
    expect(data()!.mySections).toEqual([]);
    expect(data()!.careTeamStudents).toEqual({ items: [], totalCount: 0 });
  });

  it('show without the sections and the care team students when those could not be read', () => {
    const { http, data } = setUp('specialist');
    for (const url of [SECTIONS, PENDING, STUDENTS]) {
      http.expectOne(url).flush(null, { status: 503, statusText: 'Unavailable' });
    }
    expect(data()!.mySections).toEqual([]);
    expect(data()!.myPendingObjectives).toEqual([]);
    expect(data()!.careTeamStudents).toEqual({ items: [], totalCount: 0 });
  });

  it('have the objectives that wait for a specialist, and stand without them when they could not be read', () => {
    const item = { kind: 'NoSession', subjectId: 'o1', iepId: 'i1', since: '2026-04-06' };
    const read = () => {
      const { http, data } = setUp('specialist');
      http.expectOne(SECTIONS).flush([]);
      http.expectOne(PENDING).flush([]);
      http.expectOne(STUDENTS).flush({ items: [], totalCount: 0 });
      return data()!.worthALook;
    };
    answerAttention = (asked) => asked.flush({ waitsForDecision: [], worthALook: [item] });
    expect(read()).toEqual([item]);

    TestBed.resetTestingModule();
    answerAttention = (asked) => asked.flush(null, { status: 503, statusText: 'Unavailable' });
    expect(read()).toEqual([]);
  });

  describe('with the accommodations in class', () => {
    const answerOthers = (http: HttpTestingController) => {
      http.expectOne(SECTIONS).flush([]);
      http.expectOne(PENDING).flush([]);
      http.expectOne(STUDENTS).flush({ items: [], page: 1, pageSize: 5, totalCount: 0 });
    };

    it('have them for a teacher', () => {
      const { http, data } = setUp('teacher');
      answerOthers(http);
      const student = { accommodations: [{ mark: 'New' }] };
      http.expectOne(CLASSES).flush([student]);
      expect(data()!.classAccommodations).toEqual([student]);
    });

    it('do not ask for them for who is no teacher', () => {
      const { http, data } = setUp('specialist');
      http.expectNone(CLASSES);
      answerOthers(http);
      expect(data()!.classAccommodations).toEqual([]);
    });

    it('show without them when they could not be read', () => {
      const { http, data } = setUp('teacher');
      answerOthers(http);
      http.expectOne(CLASSES).flush(null, { status: 503, statusText: 'Unavailable' });
      expect(data()!.classAccommodations).toEqual([]);
    });
  });

  it.each([
    { answers: 'their number', students: 4, shown: 4 },
    { answers: 'none when that could not be read', students: null, shown: 0 },
  ])('have with how many students a specialist has sessions: $answers', ({ students, shown }) => {
    const { http, data } = setUpWith(
      (asked) =>
        students === null
          ? asked.flush(null, { status: 503, statusText: 'Unavailable' })
          : asked.flush({ items: [{}], totalCount: students }),
      'specialist',
    );
    for (const url of [SECTIONS, PENDING]) http.expectOne(url).flush([]);
    http.expectOne(STUDENTS).flush({ items: [], page: 1, pageSize: 5, totalCount: 0 });
    expect(data()!.sessionStudents).toBe(shown);
  });

  it.each([
    { answers: 'as they come', fails: false },
    { answers: 'none when they could not be read', fails: true },
  ])('have the sessions that need action from a specialist: $answers', ({ fails }) => {
    const waiting = { items: [{ session: { id: 'x4' } }], totalCount: 9 };
    answerAction = (asked) =>
      fails ? asked.flush(null, { status: 503, statusText: 'Unavailable' }) : asked.flush(waiting);
    const { http, data } = setUp('specialist');
    for (const url of [SECTIONS, PENDING]) http.expectOne(url).flush([]);
    http.expectOne(STUDENTS).flush({ items: [line], page: 1, pageSize: 5, totalCount: 1 });
    expect(data()!.sessionsNeedingAction).toEqual(fails ? { items: [], totalCount: 0 } : waiting);
    // The rest of the page stands.
    expect(data()!.careTeamStudents.totalCount).toBe(1);
  });

  it.each(['branch_special_education_supervisor', 'special_education_supervisor'])(
    'have the rejected objectives that a %s wrote, and of the reports to publish only those of who left',
    (role) => {
      const { http, data } = setUp(role);
      const rejected = {
        objectiveId: 'o1',
        iepId: 'i1',
        performance: { ar: null, en: 'Reads the names of friends' },
        student: line.student,
        state: 'Rejected',
        rejectReason: 'Say how many',
        rejectCode: null,
        since: '2026-03-05T08:00:00Z',
      };
      http.expectOne(PENDING).flush([rejected]);
      http.expectNone('/api/v1/iep/reports/to-publish');
      http.expectOne(OF_WHO_LEFT).flush([{ reportId: 'r1' }]);
      if (role === 'branch_special_education_supervisor') {
        http.expectOne(WAITING).flush({ count: 0 });
      }
      http.expectNone(SECTIONS);
      expect(data()!.myPendingObjectives).toEqual([rejected]);
      expect(data()!.reportsOfWhoLeft).toEqual([{ reportId: 'r1' }]);
    },
  );
});

describe('the parts of the staff home that depend on who may fix or answer something', () => {
  const OVERVIEW = '/api/v1/organization/overview';
  const supervision = {
    hasHeadSupervisor: false,
    branchIdsWithoutSupervisor: ['b1'],
    branchIdsWithWaitingAppointment: [],
  };

  /** Works in b1 and holds these roles there; b2 is another branch of theirs. */
  function setUp(systemKeys: string[], permissions: string[] = []) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        {
          provide: AuthService,
          useValue: {
            hasPermission: (p: string | string[]) =>
              [p].flat().every((code) => permissions.includes(code)),
            hasPermissionAny: (p: string[]) => p.some((code) => permissions.includes(code)),
          },
        },
      ],
    });
    const branch = (id: string, keys: string[]) => ({
      ...{ id, code: id, nameAr: '', nameEn: '', isActive: true },
      roles: keys.map((systemKey) => ({ id: systemKey, nameAr: '', nameEn: '', systemKey })),
    });
    TestBed.inject(BranchContextService).replace({
      userId: 'u1',
      branches: [branch('b1', systemKeys), branch('b2', ['branch_special_education_supervisor'])],
      activeBranchId: 'b1',
    });
    const http = TestBed.inject(HttpTestingController);
    let data: HomeData | undefined;
    TestBed.inject(HomeApi)
      .staff()
      .subscribe((d) => (data = d));
    return {
      http,
      /** Answers what is left with nothing. */
      data: () => {
        for (const request of http.match(() => true)) {
          const { url } = request.request;
          request.flush(
            url.endsWith('/home') ? null : { items: [], totalCount: 0, worthALook: [] },
          );
        }
        return data!;
      },
    };
  }

  it.each([
    { status: 503, named: ['sessionsNeedingAction'] },
    { status: 0, named: ['sessionsNeedingAction'] },
    // Who may not read a part has nothing there, and trying again cannot help.
    { status: 403, named: [] },
  ])('name the part that could not be read, unless it was refused: $status', (answer) => {
    const { http, data } = setUp(['teacher']);
    const asked = http.expectOne(NEEDING_ACTION);
    if (answer.status) asked.flush(null, { status: answer.status, statusText: 'No' });
    else asked.error(new ProgressEvent('error'));
    expect(data().failed).toEqual(answer.named);
  });

  it('name each of several that could not be read, also of those for everybody', () => {
    const { http, data } = setUp(['teacher']);
    for (const url of ['/api/v1/students/home', '/api/v1/education/home', CLASSES])
      http.expectOne(url).flush(null, { status: 503, statusText: 'Unavailable' });
    expect(data().failed).toEqual(['students', 'education', 'classAccommodations']);
  });

  it('have how many conversations wait in the active branch, for its Supervisor', () => {
    const { http, data } = setUp(['branch_special_education_supervisor']);
    http.expectOne(WAITING).flush({ count: 3 });
    expect(data().waitingConversations).toBe(3);
  });

  it('say so when that could not be read', () => {
    const { http, data } = setUp(['branch_special_education_supervisor']);
    http.expectOne(WAITING).flush(null, { status: 503, statusText: 'Unavailable' });
    const { failed, waitingConversations } = data();
    expect(failed).toEqual(['waitingConversations']);
    expect(waitingConversations).toBe(0);
  });

  it.each([
    'branch_manager',
    'academic_coordinator',
    'company_admin',
    'teacher',
    'special_education_supervisor',
  ])('ask for it in the branch that %s supervises, when the active one is another', (role) => {
    const { http, data } = setUp([role]);
    http.expectOne(WAITING.replace('b1', 'b2')).flush({ count: 3 });
    expect(data().waitingConversations).toBe(3);
  });

  it('have the numbers of the branches, and say when these could not be read', () => {
    const numbers = [{ branchId: 'b1', students: 4 }];
    const read = (answer: object | null) => {
      const { http, data } = setUp(['company_admin']);
      http
        .expectOne('/api/v1/iep/overview/branches')
        .flush(answer, answer ? {} : { status: 503, statusText: 'Unavailable' });
      const { overviewBranches, failed } = data();
      TestBed.resetTestingModule();
      return { overviewBranches, failed };
    };
    expect(read(numbers)).toEqual({ overviewBranches: numbers, failed: [] });
    expect(read(null)).toEqual({ overviewBranches: [], failed: ['overviewBranches'] });
  });

  it('have the objectives that wait for a teacher, without those of the branch that they supervise', () => {
    const { http, data } = setUp(['teacher']);
    const item = (branchId: string) => ({ kind: 'NoSession', subjectId: branchId, branchId });
    http.expectOne(ATTENTION).flush({ waitsForDecision: [], worthALook: [item('b1'), item('b2')] });
    expect(data().worthALook.map((i) => i.branchId)).toEqual(['b1']);
  });

  it('count in the catalog what waits for the Head Supervisor', () => {
    setUp(['special_education_supervisor']);
    const http = TestBed.inject(HttpTestingController);
    let work: CatalogWork | undefined;
    TestBed.inject(HomeApi)
      .catalogWork()
      .subscribe((w) => (work = w));
    http.expectOne((r) => r.url === '/api/v1/catalog/own-text').flush({ totalCount: 2 });
    for (const list of http.match((r) => r.params.get('review') === 'needed')) {
      const n = /\/(goals|tools)$/.test(list.request.url) ? 3 : 0;
      list.flush({ totalCount: n });
    }
    expect(work).toEqual({ ownText: 2, notReviewed: 6 });
  });

  it('have no number of what is not reviewed when one of the lists could not be read', () => {
    setUp(['special_education_supervisor']);
    const http = TestBed.inject(HttpTestingController);
    let work: CatalogWork | undefined;
    TestBed.inject(HomeApi)
      .catalogWork()
      .subscribe((w) => (work = w));
    http.expectOne((r) => r.url === '/api/v1/catalog/own-text').flush({ totalCount: 2 });
    for (const list of http.match((r) => r.params.get('review') === 'needed')) {
      if (list.request.url.endsWith('/goals'))
        list.flush(null, { status: 503, statusText: 'Unavailable' });
      else list.flush({ totalCount: 3 });
    }
    expect(work).toEqual({ ownText: 2, notReviewed: null });
  });

  it.each([
    ['the users', ['identity.users.view'], supervision],
    ['the users, to appoint only', ['identity.supervisors.appoint'], supervision],
    ['no users', [], null],
  ])('have the missing supervisors for who may open %s', (_, held, shown) => {
    const { http, data } = setUp(['company_admin'], ['organization.branches.view', ...held]);
    http.expectOne(OVERVIEW).flush({ branches: [], supervision });
    expect(data().overview!.supervision).toEqual(shown);
  });

  it.each([
    ['may open the list', ['education.structure.view', 'education.teachers.view'], ['b1', 'b2']],
    ['may not open it in the active branch', ['education.structure.view'], ['b2']],
  ])('have who has no specialization for someone who %s', (_, held, branches) => {
    const { http, data } = setUp(['academic_coordinator'], held);
    http.expectOne('/api/v1/education/home').flush({
      ...{ academicYearId: null, branches: [] },
      withoutSpecialization: [
        { branchId: 'b1', count: 2 },
        { branchId: 'b2', count: 1 },
      ],
    });
    expect(data().education!.withoutSpecialization.map((b) => b.branchId)).toEqual(branches);
  });
});

describe('the parts of the parent home', () => {
  const CONVERSATIONS = '/api/v1/conversations/mine/unopened';
  const unopened = { conversationId: 'c2', studentId: 's1' };
  const NEXT = '/api/v1/iep/my-children/next-sessions';
  const next = { studentId: 's1', day: '2026-04-07', service: { ar: 'النطق', en: 'Speech' } };
  const CHILDREN = '/api/v1/students/my-children';
  const TO_ANSWER = '/api/v1/diagnosis/my-children/parent-items-to-answer';
  const TO_DO = '/api/v1/conversations/activity-requests/to-do';
  const UNOPENED = '/api/v1/iep/my-children/reports/unopened';
  const report = { studentId: 's1', reportId: 'r1', firstDay: '2026-03-15', lastDay: '2026-06-15' };
  const child = { studentId: 's1', fullNameAr: 'هدى', studentNumber: 'RA-1' };
  const request = { conversationId: 'c1', studentId: 's1', title: 'This week', count: 2 };

  function setUp() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
        { provide: AuthService, useValue: { hasPermission: () => false } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    let data: HomeData | undefined;
    TestBed.inject(HomeApi)
      .parent()
      .subscribe((d) => (data = d));
    return { http, data: () => data! };
  }

  it('are the children, and those with items to answer', () => {
    const { http, data } = setUp();
    http.expectOne(CHILDREN).flush([child]);
    http.expectOne(TO_ANSWER).flush([{ studentId: 's1', itemCount: 3 }]);
    http.expectOne(TO_DO).flush([request]);
    http.expectOne(UNOPENED).flush([report]);
    http.expectOne(CONVERSATIONS).flush([unopened]);
    http.expectOne(NEXT).flush([next]);
    expect(data().nextSessions).toEqual([next]);
    expect(data().unopenedConversations).toEqual([unopened]);
    expect(data().children).toEqual([child]);
    expect(data().parentItemsToAnswer).toEqual([{ studentId: 's1', itemCount: 3 }]);
    expect(data().activitiesToDo).toEqual([request]);
    expect(data().unopenedReports).toEqual([report]);
  });

  it('show the children also when what is asked could not be read', () => {
    const { http, data } = setUp();
    http.expectOne(CHILDREN).flush([child]);
    http.expectOne(TO_ANSWER).flush(null, { status: 503, statusText: 'Unavailable' });
    http.expectOne(TO_DO).flush(null, { status: 503, statusText: 'Unavailable' });
    http.expectOne(UNOPENED).flush(null, { status: 503, statusText: 'Unavailable' });
    http.expectOne(CONVERSATIONS).flush(null, { status: 503, statusText: 'Unavailable' });
    http.expectOne(NEXT).flush([next]);
    expect(data().nextSessions).toEqual([next]);
    expect(data().failed).toEqual([
      'parentItemsToAnswer',
      'activitiesToDo',
      'unopenedReports',
      'unopenedConversations',
    ]);
    expect(data().unopenedConversations).toEqual([]);
    expect(data().unopenedReports).toEqual([]);
    expect(data().children).toEqual([child]);
    expect(data().parentItemsToAnswer).toEqual([]);
  });

  it('are all there but the next sessions when these could not be read', () => {
    const { http, data } = setUp();
    http.expectOne(CHILDREN).flush([child]);
    http.expectOne(TO_ANSWER).flush([]);
    http.expectOne(TO_DO).flush([request]);
    http.expectOne(UNOPENED).flush([report]);
    http.expectOne(CONVERSATIONS).flush([unopened]);
    http.expectOne(NEXT).flush(null, { status: 503, statusText: 'Unavailable' });
    expect(data().nextSessions).toEqual([]);
    expect(data().children).toEqual([child]);
    expect(data().activitiesToDo).toEqual([request]);
    expect(data().unopenedReports).toEqual([report]);
    expect(data().unopenedConversations).toEqual([unopened]);
  });
});
