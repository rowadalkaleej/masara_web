import { expectFocusNotNowOn } from '@shared/testing';
import { TestBed } from '@angular/core/testing';
import { openEducation } from '../feature-teachers/testing';

const EDUCATION = '/api/v1/education';
const named = (id: string, nameEn: string) => ({ id, code: id, nameAr: id, nameEn });
const YEARS = [
  { ...named('y2', 'Year 1449'), status: 'Planned' },
  { ...named('y1', 'Year 1448'), status: 'Active' },
  { ...named('y3', 'Year 1447'), status: 'Completed' },
  { ...named('y0', 'Year 1440'), status: 'Archived' },
];
/** Where the names are read from, and the answer. The API gives the archived years only when they are asked for. */
const NAMES = {
  years: [`${EDUCATION}/academic-years`, YEARS],
  programs: [`${EDUCATION}/programs/lookup`, [named('p1', 'Inclusion')]],
  stages: [`${EDUCATION}/stages/lookup`, [named('st1', 'Primary')]],
  grades: [`${EDUCATION}/grades/lookup`, [named('gr1', 'Grade one')]],
  domains: ['/api/v1/catalog/domains/lookup', [named('d1', 'Movement')]],
} as const;
type Part = keyof typeof NAMES;
interface Held {
  broken?: Part;
  late?: Part;
  may?: string[];
}

const group = {
  ...named('g1', 'Group A'),
  ...{ academicYearId: 'y1', programId: 'p1', stageId: 'st1', gradeId: 'gr1' },
  ...{ status: 'Active', capacity: 20 },
};
const withoutGrade = { ...group, id: 'g2', gradeId: null };
const alone = { ...withoutGrade, id: 'g3', programId: null, stageId: null };

const MAY = [
  ...['education.structure.view', 'education.groups.view', 'education.groups.manage'],
  ...['education.calendar.view', 'catalog.view'],
];

/** Opens a page of the groups. The names of `broken` cannot be read, and those of `late` are not there yet. */
async function open(
  path: string,
  address: string,
  body: object,
  { broken, late, may = MAY }: Held,
) {
  const page = await openEducation(path, may, 'en');
  (await page.requestTo(address)).flush(body);
  const read = new Set<string>();
  for (const [part, [from, names]] of Object.entries(NAMES)) {
    for (const request of page.http.match((r) => r.url === from)) {
      read.add(part);
      const leftOut = request.request.params.get('includeArchived') === 'false' ? 'Archived' : null;
      if (part === broken) request.flush(null, { status: 503, statusText: 'Unavailable' });
      else if (part !== late) {
        request.flush(names.filter((n) => !('status' in n) || n.status !== leftOut));
      }
    }
  }
  await page.tick();
  const { el } = page;
  return {
    ...page,
    /** The parts whose names were asked for. */
    read,
    notices: () =>
      [...el.querySelectorAll('app-load-failed [role=alert]')].map((n) => n.textContent.trim()),
    /** Presses "Try again". The addresses that were asked, and the names of this part are there. */
    retry: async (part: Part) => {
      el.querySelector<HTMLButtonElement>('app-load-failed button')!.click();
      await page.tick();
      const asked = page.http.match((r) => r.url.startsWith('/api/')).filter((r) => !r.cancelled);
      for (const request of asked) request.flush([...NAMES[part][1]]);
      await page.tick();
      return asked.map((r) => r.request.url);
    },
  };
}

describe('the list of groups', () => {
  function openList(held: Held, items: object[]) {
    const answer = { items, page: 1, pageSize: 20, totalCount: items.length };
    return open('/education/groups', `${EDUCATION}/groups`, answer, held);
  }

  /** The year, the program, and the grade or the stage of each group. */
  async function names(held: Held = {}, items: object[] = [group, withoutGrade, alone]) {
    const { rows } = await openList(held, items);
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

  it('names an archived year too', async () => {
    expect(await names({}, [{ ...group, academicYearId: 'y0' }])).toEqual([
      ['Year 1440', 'Inclusion', 'Grade one'],
    ]);
  });

  it('offers no archived year, neither to filter by nor to copy groups to', async () => {
    const { el, tick } = await openList({}, [group]);
    /** What the list that opened last offers. */
    const options = () => [
      ...[...document.querySelectorAll('[role=listbox]')]
        .at(-1)!
        .querySelectorAll<HTMLElement>('mat-option'),
    ];
    const offered = () => options().map((option) => option.textContent.trim());
    const field = (label: string, root: ParentNode) =>
      root.querySelector<HTMLElement>(`[aria-label="${label}"]`)!;
    field('education.fields.academicYear', el).click();
    await tick();
    expect(offered()).toEqual(['education.groups.allYears', 'Year 1449', 'Year 1448', 'Year 1447']);
    document.querySelector<HTMLElement>('mat-option')!.click();
    await tick();

    [...el.querySelectorAll('button')]
      .find((b) => b.textContent.includes('education.groups.copy'))!
      .click();
    await tick();
    field('education.groups.targetYear', document).click();
    await tick();
    expect(offered()).toEqual(['Year 1449', 'Year 1448', 'Year 1447']);

    // The copy says what is still to choose.
    const copy = document.querySelector<HTMLElement>(
      'app-copy-groups-dialog button[matbutton=filled]',
    )!;
    const press = async (button: HTMLElement) => {
      button.focus();
      button.click();
      await tick();
    };
    await press(copy);
    expectFocusNotNowOn('education.groups.copy', 'education.groups.chooseTargetYear');
    await press(options()[0]);
    await press(
      document.querySelector<HTMLElement>('app-copy-groups-dialog input[type=checkbox]')!,
    );
    await press(copy);
    expectFocusNotNowOn('education.groups.copy', 'common.nothingChosen');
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

  it.each(without.map(([part]) => part))(
    'reads the names of the %s again when asked to',
    async (broken) => {
      const { el, notices, retry } = await openList({ broken }, [group, withoutGrade]);
      expect(notices()).toEqual(['education.namesFailed']);
      expect(await retry(broken)).toEqual([NAMES[broken][0]]);
      expect(notices()).toEqual([]);
      expect(el.querySelector('app-data-table')!.textContent).not.toContain(
        'audit.nameUnavailable',
      );
    },
  );
});

describe('the page of a group', () => {
  const PAGE = '/education/groups/g1';
  const ADDRESS = `${EDUCATION}/branches/ruh/groups/g1`;
  const whole = { ...group, domainIds: ['d1'], ageMinMonths: null, ageMaxMonths: null };

  const NAMED = ['academicYear', 'program', 'stage', 'grade', 'domains'];

  /** What stands beside each of these. */
  async function names(held: Held = {}, own: object = {}) {
    const { el } = await open(PAGE, ADDRESS, { ...whole, ...own }, held);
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

  it.each(Object.keys(NAMES) as Part[])(
    'reads the names of the %s again when asked to',
    async (broken) => {
      const { el, notices, retry } = await open(PAGE, ADDRESS, whole, { broken });
      expect(notices()).toEqual(['education.namesFailed']);
      expect(await retry(broken)).toEqual([NAMES[broken][0]]);
      expect(notices()).toEqual([]);
      expect(el.textContent).not.toContain('audit.nameUnavailable');
    },
  );

  it.each([
    ['domains', 'catalog.view', 'domains'],
    ['years', 'education.calendar.view', 'academicYear'],
  ] as const)(
    'offers no "Try again" for the names of the %s to who may not read them',
    async (part, permission, field) => {
      const may = MAY.filter((p) => p !== permission);
      const { el, read, notices } = await open(PAGE, ADDRESS, whole, { may, broken: part });
      expect(notices()).toEqual([]);
      expect(read.has(part)).toBe(false);
      const label = [...el.querySelectorAll('dt')].find(
        (dt) => dt.textContent.trim() === `education.fields.${field}`,
      )!;
      expect(label.nextElementSibling!.textContent.trim()).toBe('audit.nameUnavailable');
    },
  );
});
