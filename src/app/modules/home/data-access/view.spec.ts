import { HomeData } from './models';
import { badgeCounts, shownBranches } from './view';

/** Someone who works in these branches, the first of which is active, with these roles there. */
const working = (roles: Record<string, string[]> = {}) => {
  const branches = Object.entries(roles).map(([id, keys]) => ({
    ...{ id, code: id, nameAr: '', nameEn: '', isActive: true },
    roles: keys.map((systemKey) => ({ id: systemKey, nameAr: '', nameEn: '', systemKey })),
  }));
  return {
    branches: () => branches,
    activeBranch: () => branches[0] ?? null,
    holdsRole: (wanted: readonly string[]) =>
      branches.some((b) => b.roles.some((r) => wanted.includes(r.systemKey))),
  };
};
const nobody = working();
const SUPERVISOR = 'branch_special_education_supervisor';
const HEAD = 'special_education_supervisor';
const waitsIn = (branchId: string, waitingForDecision: number) => ({
  ...{ branchId, nameAr: '', nameEn: '', canDecide: true, students: 9, waitingForDecision },
  ...{ longestWaitDays: 1, overdueConversations: 0 },
});

const data = (): HomeData => ({
  students: {
    branches: [
      { branchId: 'b1', active: 10, applicants: 1, sheetsToApprove: 2, yearResultsToApprove: 1 },
      { branchId: 'b2', active: 20, applicants: 0, sheetsToApprove: 3, yearResultsToApprove: 0 },
    ],
    grades: [
      { branchId: 'b1', gradeId: 'g', gradeNameAr: 'أول', gradeNameEn: 'First', students: 10 },
      { branchId: 'b2', gradeId: 'g', gradeNameAr: 'أول', gradeNameEn: 'First', students: 20 },
    ],
    myStudents: null,
    teaching: [],
    yearResultsWaiting: [],
  },
  education: {
    academicYearId: 'y',
    branches: [
      { branchId: 'b1', groups: 2, teachers: 3 },
      { branchId: 'b2', groups: 4, teachers: 5 },
    ],
    withoutSpecialization: [],
  },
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

describe('home branch view', () => {
  it('lists every branch the numbers come from', () => {
    expect([...shownBranches(data())].sort()).toEqual(['b1', 'b2']);
  });

  it('lists nothing for an empty home', () => {
    const d = data();
    expect(shownBranches({ ...d, students: null, education: null }).size).toBe(0);
  });

  it('counts the menu badges', () => {
    const counts = badgeCounts(data(), nobody);
    expect(counts['/students/scores']).toBe(5);
    expect(counts['/students/results']).toBe(1);
    expect(counts['/diagnosis']).toBe(0);
  });

  it('counts all sessions to finish at "My sessions", also those that the page does not name', () => {
    const d = { ...data(), sessionsNeedingAction: { items: [], totalCount: 12 } };
    expect(badgeCounts(d, nobody)['/iep/sessions']).toBe(12);
  });

  it('counts the reports that a guardian has not opened at "My children"', () => {
    const report = (reportId: string) => ({
      ...{ reportId, studentId: 's1', kind: 'OnDemand' as const, isUpdated: false },
      ...{ firstDay: '2026-03-15', lastDay: '2026-06-15' },
    });
    const d = { ...data(), unopenedReports: [report('r1'), report('r2')] };
    expect(badgeCounts(d, nobody)['/my-children']).toBe(2);
  });

  it('counts the conversations a guardian has not opened, also with a report alone, and those that wait for a Supervisor', () => {
    const unopenedConversations = ['c1', 'c2'].map((conversationId) => ({
      conversationId,
      studentId: 's1',
      hasNewMessage: conversationId === 'c1',
    }));
    const counts = badgeCounts(
      { ...data(), unopenedConversations, waitingConversations: 4 },
      working({ b1: [SUPERVISOR] }),
    );
    expect(counts['/conversations']).toBe(2);
    expect(counts['/conversations/inbox']).toBe(4);
  });

  it.each([
    ['the active branch of a Supervisor', working({ b1: [SUPERVISOR], b2: [SUPERVISOR] }), 7, 4],
    // The page shows b2, and the inbox is that of b1.
    ['the one that they supervise', working({ b1: ['teacher'], b2: [SUPERVISOR] }), 2, 0],
    ['no branch of the Head Supervisor', working({ b1: [HEAD, SUPERVISOR] }), 0, 4],
    ['no branch of a Branch Manager', working({ b1: ['branch_manager'] }), 0, 0],
  ])('counts at Home the students who wait for a decision in %s', (_, context, home, inbox) => {
    const counts = badgeCounts(
      {
        ...data(),
        overviewBranches: [waitsIn('b1', 7), waitsIn('b2', 2)],
        waitingConversations: 4,
      },
      context,
    );
    expect([counts['/home'], counts['/conversations/inbox']]).toEqual([home, inbox]);
  });

  it('has no count, not zero, for each menu entry whose part could not be read', () => {
    const counts = badgeCounts(
      {
        ...data(),
        students: null,
        failed: [
          'students',
          'mySections',
          'sessionsNeedingAction',
          'unopenedReports',
          'unopenedConversations',
        ],
      },
      nobody,
    );
    expect(counts).toEqual({
      '/home': 0,
      '/students/scores': null,
      '/students/results': null,
      '/diagnosis': null,
      '/iep/sessions': null,
      '/my-children': null,
      '/conversations': null,
      '/conversations/inbox': 0,
    });
  });

  it('has no count, not zero, at Home and the inbox when the numbers could not be read', () => {
    const counts = badgeCounts(
      { ...data(), failed: ['overviewBranches', 'waitingConversations'] },
      working({ b1: [SUPERVISOR] }),
    );
    expect([counts['/home'], counts['/conversations/inbox']]).toEqual([null, null]);
  });

  it('counts the sections assigned or returned to the user at Diagnosis', () => {
    const waiting = (sectionId: string, state: 'Open' | 'Returned') => ({
      sectionId,
      educationalDiagnosisId: 'e1',
      discipline: { id: 'd1', code: 'SPEECH', nameAr: 'النطق', nameEn: 'Speech' },
      student: {
        id: 's1',
        studentNumber: 'RA-1',
        fullNameAr: 'طالب',
        fullNameEn: null,
        status: 'Active',
        branchId: 'b1',
      },
      state,
      returnReason: null,
      since: '2026-03-05T08:00:00Z',
    });
    const d = { ...data(), mySections: [waiting('sec1', 'Returned'), waiting('sec2', 'Open')] };
    expect(badgeCounts(d, nobody)['/diagnosis']).toBe(2);
  });
});
