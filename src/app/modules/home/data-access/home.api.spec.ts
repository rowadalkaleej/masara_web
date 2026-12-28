import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { APP_CONFIG, AuthService, BranchContextService } from '@core';
import { HomeApi } from './home.api';
import { HomeData } from './models';

const UNCOVERED = '/api/v1/diagnosis/care-team/uncovered';
const SECTIONS = '/api/v1/diagnosis/sections/mine';
const PENDING = '/api/v1/iep/pending-objectives/mine';
const STUDENTS = '/api/v1/diagnosis/care-team/my-students?page=1&pageSize=5';
const CLASSES = '/api/v1/iep/accommodations/mine';
const SESSIONS = '/api/v1/iep/sessions/mine?page=1&pageSize=1';
const NEEDING_ACTION = '/api/v1/iep/sessions/mine/needing-action?page=1&pageSize=5';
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
  beforeEach(() => {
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
    } else {
      http.expectNone(SESSIONS);
      http.expectNone(NEEDING_ACTION);
    }
    return { http, data: () => data };
  }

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
    'have the rejected objectives that a %s wrote, and the reports to publish',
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
      const toPublish = { reportId: 'r1', student: line.student };
      http.expectOne('/api/v1/iep/reports/to-publish').flush([toPublish]);
      http.expectNone(SECTIONS);
      expect(data()!.myPendingObjectives).toEqual([rejected]);
      expect(data()!.reportsToPublish).toEqual([toPublish]);
    },
  );
});

describe('the parts of the parent home', () => {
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
    expect(data().unopenedReports).toEqual([]);
    expect(data().children).toEqual([child]);
    expect(data().parentItemsToAnswer).toEqual([]);
  });
});
