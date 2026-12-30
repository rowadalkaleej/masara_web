import { TestBed } from '@angular/core/testing';
import { openEducation } from '../feature-teachers/testing';

const EDUCATION = '/api/v1/education';
const named = (id: string, nameEn: string) => ({ id, code: id, nameAr: id, nameEn });
/** Where the names are read from, and the answer. */
const NAMES = {
  years: [`${EDUCATION}/academic-years`, [{ ...named('y1', 'Year 1448'), status: 'Active' }]],
  programs: [`${EDUCATION}/programs/lookup`, [named('p1', 'Inclusion')]],
  stages: [`${EDUCATION}/stages/lookup`, [named('st1', 'Primary')]],
  grades: [`${EDUCATION}/grades/lookup`, [named('gr1', 'Grade one')]],
  domains: ['/api/v1/catalog/domains/lookup', [named('d1', 'Movement')]],
} as const;
type Part = keyof typeof NAMES;
interface Held {
  broken?: Part;
  late?: Part;
}

const group = {
  ...named('g1', 'Group A'),
  ...{ academicYearId: 'y1', programId: 'p1', stageId: 'st1', gradeId: 'gr1' },
  ...{ status: 'Active', capacity: 20 },
};
const withoutGrade = { ...group, id: 'g2', gradeId: null };
const alone = { ...withoutGrade, id: 'g3', programId: null, stageId: null };

/** Opens a page of the groups. The names of `broken` cannot be read, and those of `late` are not there yet. */
async function open(path: string, address: string, body: object, { broken, late }: Held) {
  const may = ['education.structure.view', 'education.groups.view'];
  const page = await openEducation(path, may, 'en');
  (await page.requestTo(address)).flush(body);
  for (const [part, [from, names]] of Object.entries(NAMES)) {
    for (const request of page.http.match((r) => r.url === from)) {
      if (part === broken) request.flush(null, { status: 503, statusText: 'Unavailable' });
      else if (part !== late) request.flush([...names]);
    }
  }
  await page.tick();
  return page;
}

describe('the list of groups', () => {
  /** The year, the program, and the grade or the stage of each group. */
  async function names(held: Held = {}, items: object[] = [group, withoutGrade, alone]) {
    const answer = { items, page: 1, pageSize: 20, totalCount: items.length };
    const { rows } = await open('/education/groups', `${EDUCATION}/groups`, answer, held);
    return rows().map((row) =>
      ['year', 'program', 'grade'].map((column) =>
        row.querySelector(`.mat-column-${column}`)!.textContent.trim(),
      ),
    );
  }

  it('names the year, the program, and the grade or the stage, and says "—" for none', async () => {
    expect(await names()).toEqual([
      ['Year 1448', 'Inclusion', 'Grade one'],
      ['Year 1448', 'Inclusion', 'Primary'],
      ['Year 1448', '—', '—'],
    ]);
  });

  it('does not say "—" for a program that is not among the names that were read', async () => {
    expect(await names({}, [{ ...group, programId: 'p9' }])).toEqual([
      ['Year 1448', 'audit.nameUnavailable', 'Grade one'],
    ]);
  });

  /** The list without the names of one part, which `mark` stands for. */
  const without: [Part, (mark: string) => string[][]][] = [
    [
      'years',
      (mark) => [
        [mark, 'Inclusion', 'Grade one'],
        [mark, 'Inclusion', 'Primary'],
        [mark, '—', '—'],
      ],
    ],
    [
      'programs',
      (mark) => [
        ['Year 1448', mark, 'Grade one'],
        ['Year 1448', mark, 'Primary'],
        ['Year 1448', '—', '—'],
      ],
    ],
    [
      'grades',
      (mark) => [
        ['Year 1448', 'Inclusion', mark],
        ['Year 1448', 'Inclusion', 'Primary'],
        ['Year 1448', '—', '—'],
      ],
    ],
    [
      'stages',
      (mark) => [
        ['Year 1448', 'Inclusion', 'Grade one'],
        ['Year 1448', 'Inclusion', mark],
        ['Year 1448', '—', '—'],
      ],
    ],
  ];

  it.each(without)('says that the names of the %s could not be read', async (broken, rows) => {
    expect(await names({ broken })).toEqual(rows('audit.nameUnavailable'));
  });

  it.each(without)('does not say "—" while the names of the %s load', async (late, rows) => {
    expect(await names({ late })).toEqual(rows('…'));
  });
});

describe('the page of a group', () => {
  const NAMED = ['academicYear', 'program', 'stage', 'grade', 'domains'];

  /** What stands beside each of these. */
  async function names(held: Held = {}, own: object = {}) {
    const body = { ...group, domainIds: ['d1'], ...{ ageMinMonths: null, ageMaxMonths: null } };
    const address = `${EDUCATION}/branches/ruh/groups/g1`;
    const { el } = await open('/education/groups/g1', address, { ...body, ...own }, held);
    const texts = new Map(
      [...el.querySelectorAll('dt')].map((dt) => [
        dt.textContent.trim(),
        dt.nextElementSibling!.textContent.trim(),
      ]),
    );
    return NAMED.map((field) => texts.get(`education.fields.${field}`));
  }

  it('names its year, program, stage, grade and domains, and says "—" for none', async () => {
    expect(await names()).toEqual(['Year 1448', 'Inclusion', 'Primary', 'Grade one', 'Movement']);
    TestBed.resetTestingModule();
    const nothing = { programId: null, stageId: null, gradeId: null, domainIds: [] };
    expect(await names({}, nothing)).toEqual(['Year 1448', '—', '—', '—', '—']);
  });

  /** The page without the names of one part, which `mark` stands for. */
  const without: [Part, (mark: string) => string[]][] = [
    ['years', (mark) => [mark, 'Inclusion', 'Primary', 'Grade one', 'Movement']],
    ['programs', (mark) => ['Year 1448', mark, 'Primary', 'Grade one', 'Movement']],
    ['stages', (mark) => ['Year 1448', 'Inclusion', mark, 'Grade one', 'Movement']],
    ['grades', (mark) => ['Year 1448', 'Inclusion', 'Primary', mark, 'Movement']],
    ['domains', (mark) => ['Year 1448', 'Inclusion', 'Primary', 'Grade one', mark]],
  ];

  it.each(without)('says that the names of the %s could not be read', async (broken, texts) => {
    expect(await names({ broken })).toEqual(texts('audit.nameUnavailable'));
  });

  it.each(without)('does not say "—" while the names of the %s load', async (late, texts) => {
    expect(await names({ late })).toEqual(texts('…'));
  });
});
