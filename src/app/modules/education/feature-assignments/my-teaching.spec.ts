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
  groups: [/\/groups$/, { items: [named('g1', 'فصل أ')], page: 1, pageSize: 100, totalCount: 1 }],
} as const;
type Part = keyof typeof PARTS;
interface Held {
  broken?: Part;
  late?: Part;
  /** Instead of the usual one group, by the page that is asked for. */
  groups?: (page: number) => object;
  may?: string[];
}

describe('My teaching', () => {
  const GROUPS_VIEW = 'education.groups.view';

  /** Opens the page. `broken` cannot be read until "Try again", and `late` is not answered yet. */
  async function openPage({ broken, late, groups, may = [GROUPS_VIEW] }: Held = {}) {
    const page = await openEducation('/education/my-teaching', [
      ...['education.structure.view', 'education.assignments.view_assigned'],
      ...may,
    ]);
    let asked: string[] = [];
    const answer = async (broken?: Part) => {
      asked = [];
      for (let i = 0; i < 4; i++) {
        for (const [part, [address, answer]] of Object.entries(PARTS)) {
          if (part === late) continue;
          for (const request of page.http.match((r) => address.test(r.url))) {
            if (request.cancelled) continue;
            asked.push(part);
            if (part === broken) request.flush(null, { status: 503, statusText: 'Unavailable' });
            else if (part === 'groups' && groups)
              request.flush(groups(Number(request.request.params.get('page'))));
            else request.flush(answer as object);
          }
        }
        await page.tick();
      }
      return asked;
    };
    const { el } = page;
    return {
      asked: await answer(broken),
      /** The cells of each assignment: the grade, the subject and the group. */
      cells: () =>
        page
          .rows()
          .map((row) =>
            [...row.querySelectorAll('td')].slice(0, 3).map((c) => c.textContent.trim()),
          ),
      notices: () =>
        [...el.querySelectorAll('app-load-failed [role=alert]')].map((n) => n.textContent.trim()),
      /** Presses "Try again", and gives the parts that were asked. */
      retry: async () => {
        el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
        return answer();
      },
    };
  }

  const open = async (held?: Held) => (await openPage(held)).cells();

  it('names the grade, the subject and the group of each assignment', async () => {
    expect(await open()).toEqual([
      ['الصف الأول', 'القراءة', 'g1 · فصل أ'],
      ['الصف الأول', 'القراءة', 'education.assignments.wholeGrade'],
    ]);
  });

  it('names a group beyond the first hundred of the branch', async () => {
    const groups = (page: number) => ({
      items:
        page === 1
          ? Array.from({ length: 100 }, (_, i) => named(`other${i}`, 'فصل آخر'))
          : [named('g1', 'فصل أ')],
      ...{ page, pageSize: 100, totalCount: 101 },
    });
    expect((await open({ groups }))[0]).toEqual(['الصف الأول', 'القراءة', 'g1 · فصل أ']);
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

  it.each<Part>(['grades', 'subjects', 'groups'])(
    'reads the names of the %s again when asked to',
    async (broken) => {
      const { cells, notices, retry } = await openPage({ broken });
      expect(notices()).toEqual(['education.namesFailed']);
      expect(await retry()).toEqual([broken]);
      expect(notices()).toEqual([]);
      expect(cells()[0]).toEqual(['الصف الأول', 'القراءة', 'g1 · فصل أ']);
    },
  );

  it('offers no "Try again" for the names of the groups to who may not read them', async () => {
    const { asked, cells, notices } = await openPage({ broken: 'groups', may: [] });
    expect(cells()[0]).toEqual(['الصف الأول', 'القراءة', 'audit.nameUnavailable']);
    expect(notices()).toEqual([]);
    expect(asked).not.toContain('groups');
  });
});
