import { HomeData } from './models';
import { badgeCounts, shownBranches } from './view';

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
  reportsToPublish: [],
  myStudents: [],
  uncoveredCareTeams: [],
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
    const counts = badgeCounts(data());
    expect(counts['/students/scores']).toBe(5);
    expect(counts['/students/results']).toBe(1);
    expect(counts['/diagnosis']).toBe(0);
  });

  it('counts all sessions to finish at "My sessions", also those that the page does not name', () => {
    const d = { ...data(), sessionsNeedingAction: { items: [], totalCount: 12 } };
    expect(badgeCounts(d)['/iep/sessions']).toBe(12);
  });

  it('counts the reports that a guardian has not opened at "My children"', () => {
    const report = (reportId: string) => ({
      ...{ reportId, studentId: 's1', kind: 'OnDemand' as const, isUpdated: false },
      ...{ firstDay: '2026-03-15', lastDay: '2026-06-15' },
    });
    const d = { ...data(), unopenedReports: [report('r1'), report('r2')] };
    expect(badgeCounts(d)['/my-children']).toBe(2);
  });

  it('counts the conversations a guardian has not opened, also with a report alone, and those that wait for a Supervisor', () => {
    const unopenedConversations = ['c1', 'c2'].map((conversationId) => ({
      conversationId,
      studentId: 's1',
      hasNewMessage: conversationId === 'c1',
    }));
    const counts = badgeCounts({ ...data(), unopenedConversations, waitingConversations: 4 });
    expect(counts['/conversations']).toBe(2);
    expect(counts['/conversations/inbox']).toBe(4);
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
    expect(badgeCounts(d)['/diagnosis']).toBe(2);
  });
});
