import { openEducation } from '../feature-teachers/testing';

const named = (id: string, nameAr: string) => ({ id, code: id, nameAr, nameEn: id });
/** What each part of the page is read from, and its answer. */
const PARTS = {
  terms: [
    /\/grade-subjects\/terms$/,
    [{ ...named('t1', 'الأول'), academicYearId: 'y1', yearNameAr: 'عام', isCurrent: true }],
  ],
  mine: [
    /\/me\/teaching$/,
    {
      subjects: [],
      grades: [],
      assignments: [
        ...[{ id: 'a1', kind: 'Subject', gradeId: 'gr1', subjectId: 's1', groupId: 'g1' }],
        ...[{ id: 'a2', kind: 'Subject', gradeId: 'gr1', subjectId: 's1', groupId: null }],
      ].map((a) => ({ ...a, role: 'Lead' })),
    },
  ],
  grades: [/\/grades\/lookup$/, [named('gr1', 'الصف الأول')]],
  subjects: [/\/subjects\/lookup$/, [named('s1', 'القراءة')]],
  groups: [/\/groups$/, { items: [named('g1', 'فصل أ')], page: 1, pageSize: 200, totalCount: 1 }],
} as const;
type Part = keyof typeof PARTS;

describe('My teaching', () => {
  /** Opens the page. `broken` cannot be read, and `late` is not answered yet. */
  async function open({ broken, late }: { broken?: Part; late?: Part } = {}) {
    const page = await openEducation('/education/my-teaching', [
      ...['education.structure.view', 'education.groups.view'],
      'education.assignments.view_assigned',
    ]);
    for (let i = 0; i < 4; i++) {
      for (const [part, [address, answer]] of Object.entries(PARTS)) {
        if (part === late) continue;
        for (const request of page.http.match((r) => address.test(r.url))) {
          if (request.cancelled) continue;
          if (part === broken) request.flush(null, { status: 503, statusText: 'Unavailable' });
          else request.flush(answer as object);
        }
      }
      await page.tick();
    }
    /** The cells of each assignment: the grade, the subject and the group. */
    return page
      .rows()
      .map((row) => [...row.querySelectorAll('td')].slice(0, 3).map((c) => c.textContent.trim()));
  }

  it('names the grade, the subject and the group of each assignment', async () => {
    expect(await open()).toEqual([
      ['الصف الأول', 'القراءة', 'g1 · فصل أ'],
      ['الصف الأول', 'القراءة', 'education.assignments.wholeGrade'],
    ]);
  });

  it.each<[Part, string[]]>([
    ['grades', ['audit.nameUnavailable', 'القراءة', 'g1 · فصل أ']],
    ['subjects', ['الصف الأول', 'audit.nameUnavailable', 'g1 · فصل أ']],
    ['groups', ['الصف الأول', 'القراءة', 'audit.nameUnavailable']],
  ])(
    'says that the names of the %s could not be read, not that there are none',
    async (part, row) => {
      expect((await open({ broken: part }))[0]).toEqual(row);
    },
  );

  it.each<[Part, string[]]>([
    ['grades', ['…', 'القراءة', 'g1 · فصل أ']],
    ['subjects', ['الصف الأول', '…', 'g1 · فصل أ']],
    ['groups', ['الصف الأول', 'القراءة', '…']],
  ])('does not say that there are no %s while their names load', async (part, row) => {
    expect((await open({ late: part }))[0]).toEqual(row);
  });
});
