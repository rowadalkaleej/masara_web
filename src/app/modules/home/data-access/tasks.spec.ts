import { HomeData, HomeStudent } from './models';
import { buildTasks, groupTasks, HomeTask, isoDay, summarizeTasks } from './tasks';

const student = (id: string, nameAr: string): HomeStudent => ({
  id,
  studentNumber: `RA-${id}`,
  nameAr,
  nameEn: null,
  branchId: 'b1',
});

const empty = (): HomeData => ({
  students: null,
  education: null,
  diagnosis: null,
  overview: null,
  sections: [],
  children: [],
  questionnaires: [],
  myStudents: [],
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

  it('lists only sheets with marks left, with the number left', () => {
    const data = empty();
    data.students = {
      branches: [],
      grades: [],
      myStudents: 3,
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

  it('turns approvals, diagnosis items, sections and branches into tasks', () => {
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
    };
    data.diagnosis = {
      myOpenSections: 1,
      myReturnedSections: 1,
      careTeamStudents: 2,
      toDecide: [
        {
          evaluationId: 'e1',
          student: student('s1', 'سالم'),
          typeNameAr: 'تقييم أولي',
          typeNameEn: 'Initial',
          weakPoints: 3,
          submittedAt: '2026-12-01T00:00:00Z',
        },
      ],
      suspected: [
        {
          recordId: 'r1',
          student: student('s2', 'خالد'),
          diagnosisNameAr: 'توحد',
          diagnosisNameEn: 'Autism',
          recordedAt: '2026-12-01T00:00:00Z',
        },
      ],
      due: [
        {
          recordId: 'r2',
          student: student('s3', 'فهد'),
          diagnosisNameAr: 'توحد',
          diagnosisNameEn: 'Autism',
          dueOn: '2026-12-15',
          reportExpires: true,
        },
      ],
      branches: [],
    };
    data.sections = [
      {
        evaluationId: 'e2',
        sectionId: 'x',
        studentId: 's1',
        studentNumber: 'RA1',
        studentNameAr: 'سالم',
        studentNameEn: null,
        typeNameAr: 'أولي',
        typeNameEn: 'Initial',
        disciplineNameAr: 'نطق',
        disciplineNameEn: 'Speech',
        status: 'Returned',
        itemCount: 10,
        answeredCount: 4,
        startedAt: '2026-12-01T00:00:00Z',
      },
    ];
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
          userCount: 1,
        },
      ],
    };

    const kinds = buildTasks(data, names).map((t) => [t.kind, t.tone]);
    expect(kinds).toEqual([
      ['approveSheets', 'gold'],
      ['decideEvaluation', 'gold'],
      ['verifySuspected', 'gold'],
      ['reportExpires', 'plain'],
      ['returnedSection', 'red'],
      ['branchWithoutManager', 'red'],
    ]);
  });

  it('gives a parent one task per open questionnaire, named after the child', () => {
    const data = empty();
    data.children = [
      {
        studentId: 's1',
        fullNameAr: 'سالم',
        fullNameEn: 'Salem',
        studentNumber: 'RA1',
        branchName: null,
        gradeNameAr: null,
        gradeNameEn: null,
        groupNameAr: null,
        groupNameEn: null,
      } as HomeData['children'][number],
    ];
    data.questionnaires = [
      {
        evaluationId: 'e1',
        studentId: 's1',
        typeNameAr: 'أولي',
        typeNameEn: 'Initial',
        open: true,
        startedAt: '',
      },
    ];
    const [t] = buildTasks(data, names);
    expect(t.kind).toBe('parentQuestionnaire');
    expect(t.about).toEqual({ ar: 'سالم', en: 'Salem' });
    expect(t.link).toEqual(['/my-children', 's1']);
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
      { ...task(null, 'decideEvaluation'), about: { ar: 'أ', en: 'A' } },
      { ...task(null, 'decideEvaluation'), about: { ar: 'ب', en: 'B' } },
      { ...task(null, 'decideEvaluation'), about: { ar: 'ج', en: 'C' } },
      task(null, 'enterMarks'),
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0].count).toBe(3);
    expect(rows[0].about.en).toBe('A, B +1');
    expect(rows[0].link).toEqual(['/diagnosis/tasks']);
    expect(rows[1].kind).toBe('enterMarks');
  });
});
