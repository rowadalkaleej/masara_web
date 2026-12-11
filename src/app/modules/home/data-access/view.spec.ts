import { HomeData, HomeStudent } from './models';
import { badgeCounts, shownBranches } from './view';

const student = (branchId: string): HomeStudent => ({
  id: `s-${branchId}`,
  studentNumber: 'RA-1',
  nameAr: 'طالب',
  nameEn: null,
  branchId,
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
  },
  education: {
    academicYearId: 'y',
    branches: [
      { branchId: 'b1', groups: 2, teachers: 3 },
      { branchId: 'b2', groups: 4, teachers: 5 },
    ],
  },
  diagnosis: {
    myOpenSections: 0,
    myReturnedSections: 0,
    careTeamStudents: null,
    toDecide: [
      {
        evaluationId: 'e1',
        student: student('b1'),
        typeNameAr: 'أولي',
        typeNameEn: 'Initial',
        weakPoints: 1,
        submittedAt: '2026-12-01',
      },
      {
        evaluationId: 'e2',
        student: student('b2'),
        typeNameAr: 'أولي',
        typeNameEn: 'Initial',
        weakPoints: 1,
        submittedAt: '2026-12-01',
      },
    ],
    suspected: [],
    due: [],
    branches: [
      { branchId: 'b1', inProgress: 1, submitted: 1 },
      { branchId: 'b2', inProgress: 2, submitted: 1 },
    ],
  },
  overview: null,
  sections: [],
  children: [],
  questionnaires: [],
  myStudents: [],
});

describe('home branch view', () => {
  it('lists every branch the numbers come from', () => {
    expect([...shownBranches(data())].sort()).toEqual(['b1', 'b2']);
  });

  it('lists nothing for an empty home', () => {
    const d = data();
    expect(shownBranches({ ...d, students: null, education: null, diagnosis: null }).size).toBe(0);
  });

  it('counts the menu badges', () => {
    const counts = badgeCounts(data());
    expect(counts['/students/scores']).toBe(5);
    expect(counts['/students/results']).toBe(1);
    expect(counts['/diagnosis']).toBe(2);
  });
});
