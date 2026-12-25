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
  },
  overview: null,
  children: [],
  myStudents: [],
  uncoveredCareTeams: [],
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
  });
});
