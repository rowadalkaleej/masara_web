import { Locator, Page, Route } from '@playwright/test';
import { faults } from './design-faults';
import { choose, expect, expectNoViolations, test } from './support';

// Issue 174: a list that is clicked while its options load. The API is simulated, so this spec needs no running API.

const BRANCH = 'b1';
const names = (id: string, name: string, rest = {}) => ({
  id,
  code: id.toUpperCase(),
  nameAr: `${name} (ar)`,
  nameEn: name,
  ...rest,
});
const paged = (...items: unknown[]) => ({
  items,
  page: 1,
  pageSize: 100,
  totalCount: items.length,
});

const TERM = {
  ...names('t1', 'Autumn'),
  academicYearId: 'y1',
  kind: 'Regular',
  sequence: 1,
  status: 'Active',
  isCurrent: true,
  yearNameAr: 'Year one (ar)',
  yearNameEn: 'Year one',
  startDate: '2026-01-01',
  endDate: '2026-12-31',
};
const YEAR = names('y1', 'Year one', {
  status: 'Active',
  startDate: '2026-01-01',
  endDate: '2026-12-31',
});
const GROUP = names('g1', 'Group one', {
  academicYearId: 'y1',
  branchId: BRANCH,
  gradeId: null,
  programId: null,
  status: 'Active',
  capacity: 10,
  enrolled: 3,
});
const ENROLMENT = {
  id: 'e1',
  studentId: 'st1',
  academicYearId: 'y1',
  branchId: BRANCH,
  gradeId: 'gr1',
  groupId: 'g1',
  startTermId: 't1',
  status: 'Enrolled',
  version: 1,
};
const address = { city: null, district: null, street: null, line: null };
const STUDENT = {
  id: 'st1',
  studentNumber: 'RA1',
  branchId: BRANCH,
  fullNameAr: 'سامي',
  fullNameEn: 'Sami',
  nameAr: { first: 'سامي', father: '', grandfather: '', family: '' },
  nameEn: { first: 'Sami', father: '', grandfather: '', family: '' },
  gender: 'Male',
  idType: 'NationalId',
  idNumber: '1',
  dateOfBirth: '2018-01-01',
  nationalityId: 'n1',
  hasPhoto: false,
  address,
  passport: {},
  social: {},
  noor: {},
  familyId: null,
  status: 'Active',
  previousSchools: [],
  createdAt: '2026-01-01T00:00:00Z',
  version: 1,
};
const COVERAGE = {
  academicYearId: 'y1',
  termId: 't1',
  unassigned: 1,
  rows: [
    {
      kind: 'Subject',
      gradeSubjectId: 'gs1',
      gradeId: 'gr1',
      subjectId: 's1',
      groupId: null,
      lead: null,
      coTeachers: [],
    },
  ],
};
const SHEET_SUBJECT = {
  scale: {
    gradeSubjectId: 'gs1',
    subjectId: 's1',
    subjectNameAr: 'قراءة',
    subjectNameEn: 'Reading',
    layout: 'Components',
    maxMark: 100,
    passMark: 50,
  },
  canEnter: true,
};
const SHEET = {
  scale: SHEET_SUBJECT.scale,
  components: [],
  rows: [],
  canEnter: true,
  yearOpen: true,
};
const TEACHER = {
  userId: 'u2',
  fullName: 'نورة',
  fullNameEn: 'Noura',
  employeeCode: 'T-1',
  isSpecialized: true,
};
const USER = {
  id: 'u9',
  fullName: 'Huda',
  email: 'huda@demo.masara.local',
  isActive: true,
  emailConfirmed: true,
  createdAt: '2026-01-01T00:00:00Z',
  version: 1,
  profile: {},
};

/** By the end of the address: the longest one that fits answers. */
const ANSWERS: Record<string, unknown> = {
  '/auth/refresh': {
    accessToken: 't',
    expiresAt: '2099-01-01T00:00:00Z',
    user: { id: 'u1', fullName: 'Sara', email: 'sara@demo.masara.local' },
    sessionEndsInSeconds: 3600,
    activityExtendsSession: true,
  },
  '/me/permissions': {
    branchId: BRANCH,
    permissions: [
      'education.structure.view',
      'education.structure.manage',
      'education.groups.view',
      'education.groups.manage',
      'education.assignments.view',
      'education.assignments.view_assigned',
      'education.assignments.manage',
      'identity.users.view',
      'identity.users.create',
      'identity.access.assign',
      'students.students.view',
      'students.students.manage',
      'students.enrolments.manage',
      'students.scores.view',
      'students.scores.enter',
      'students.results.approve',
      'identity.security_events.view',
      'organization.branches.view',
    ],
    portal: 'staff',
    portals: ['staff'],
    isGuardian: false,
  },
  '/me/branches': [names(BRANCH, 'Riyadh', { isActive: true, roles: [] })],
  '/me/special-education-scope': { isHeadSupervisor: false, supervisorBranches: [] },
  '/settings/effective': {},
  '/notifications/me': { unreadCount: 0, page: { items: [] } },
  '/education/home': { academicYearId: null, branches: [] },
  '/students/home': {
    branches: [],
    grades: [],
    myStudents: null,
    teaching: [],
    yearResultsWaiting: [],
  },
  '/students/results/waiting': [],
  '/education/academic-years': [YEAR],
  '/education/academic-years/y1': { ...YEAR, terms: [TERM] },
  '/grade-subjects/terms': [TERM],
  '/education/grade-subjects': [],
  '/education/groups': paged(GROUP),
  '/subjects/lookup': [names('s1', 'Reading')],
  '/assignments/coverage': COVERAGE,
  '/education/branches/b1/assignments': [
    { id: 'a1', userId: 'u2', teacherName: 'نورة', teacherNameEn: 'Noura', version: 1 },
  ],
  '/teachers/lookup': [TEACHER],
  '/me/teaching': { subjects: [], grades: [], assignments: [] },
  '/identity/users': paged(),
  '/security-events': paged(),
  '/security-events/types': ['loginSucceeded'],
  '/branches/cities': ['Jeddah'],
  '/identity/roles': paged(names('r1', 'Teacher', { level: 'branch', isActive: true })),
  '/organization/branches': paged(names(BRANCH, 'Riyadh', { isActive: true })),
  '/identity/users/u9': USER,
  '/users/u9/access': { userId: 'u9', platform: [], branches: [], waitingAppointments: [] },
  '/lists/nationalities': [names('n1', 'Saudi')],
  '/score-sheets/subjects': [SHEET_SUBJECT],
  '/score-sheets': SHEET,
  '/students/st1': STUDENT,
  '/students/st1/enrolments': [],
  '/enrolment-groups': [GROUP],
};

interface List {
  name: string;
  /** Opens the screen or dialog that has the list. */
  open: (page: Page) => Promise<unknown>;
  select: (page: Page) => Locator;
  /** The end of the address that answers with the options. */
  source: string;
  option: string;
  /** The entry for no choice, which a filter always has. */
  all?: string;
  answers?: Record<string, unknown>;
}

const goto = (path: string) => (page: Page) => page.goto(path);
const labelled = (name: string) => (page: Page) =>
  page.getByRole('combobox', { name, exact: true }).first();
const byId = (id: string) => (page: Page) => page.locator(`#${id}`);
const button = (page: Page, name: string) => page.getByRole('button', { name }).click();

async function studentDialog(page: Page, action: string) {
  await page.goto('/students/st1');
  await page.getByRole('tab', { name: 'Enrolment' }).click();
  await button(page, action);
}

const LISTS: List[] = [
  {
    name: 'year of the teaching assignments',
    open: goto('/education/assignments'),
    select: labelled('Academic year'),
    source: '/grade-subjects/terms',
    option: 'Year one',
  },
  {
    name: 'term of the teaching assignments',
    open: goto('/education/assignments'),
    select: labelled('Term'),
    source: '/grade-subjects/terms',
    option: 'Autumn',
  },
  {
    name: 'teacher to list the assignments of',
    open: goto('/education/assignments'),
    select: labelled('Teacher'),
    source: '/education/branches/b1/assignments',
    option: 'Noura',
    all: 'All teachers',
  },
  {
    name: 'teacher to assign',
    open: async (page) => {
      await page.goto('/education/assignments');
      await button(page, 'Assign a teacher');
    },
    select: byId('a-teacher'),
    source: '/teachers/lookup',
    option: 'Noura (T-1)',
  },
  {
    name: 'term of my teaching',
    open: goto('/education/my-teaching'),
    select: labelled('Term'),
    source: '/grade-subjects/terms',
    option: 'Autumn · Year one',
  },
  {
    name: 'year of a new group',
    open: goto('/education/groups/new'),
    select: byId('academicYearId'),
    source: '/education/academic-years',
    option: 'Year one',
  },
  {
    name: 'term of the grade subjects',
    open: goto('/education/grade-subjects'),
    select: byId('gs-term'),
    source: '/grade-subjects/terms',
    option: 'Autumn · Year one',
  },
  {
    name: 'subject of the grade subjects',
    open: async (page) => {
      await page.goto('/education/grade-subjects');
      await page.getByRole('radio', { name: 'By subject' }).click();
    },
    select: byId('gs-subject'),
    source: '/subjects/lookup',
    option: 'S1 · Reading',
  },
  {
    name: 'role to give a user',
    open: async (page) => {
      await page.goto('/identity/users/u9');
      await page.getByRole('tab', { name: 'Access' }).click();
    },
    select: labelled('Role'),
    source: '/identity/roles',
    option: 'Teacher · Branch',
  },
  {
    name: 'branch to give a user a role in',
    open: async (page) => {
      await page.goto('/identity/users/u9');
      await page.getByRole('tab', { name: 'Access' }).click();
      await choose(labelled('Role')(page), 'Teacher · Branch');
    },
    select: labelled('Branch'),
    source: '/organization/branches',
    option: 'Riyadh',
  },
  {
    name: 'role of a new user',
    open: async (page) => {
      await page.goto('/identity/users/new');
      await button(page, 'Add role');
    },
    select: labelled('Role'),
    source: '/identity/roles',
    option: 'Teacher · Branch',
  },
  {
    name: 'branch of a new user',
    open: async (page) => {
      await page.goto('/identity/users/new');
      await button(page, 'Add role');
      await choose(labelled('Role')(page), 'Teacher · Branch');
    },
    select: labelled('Branch'),
    source: '/organization/branches',
    option: 'Riyadh',
  },
  {
    name: 'year of the results',
    open: goto('/students/results'),
    select: labelled('Academic year'),
    source: '/education/academic-years',
    option: 'Year one',
  },
  {
    name: 'group of the results',
    open: goto('/students/results'),
    select: labelled('Group'),
    source: '/education/groups',
    option: 'Group one',
  },
  {
    name: 'year of the score sheet',
    open: goto('/students/scores'),
    select: labelled('Academic year'),
    source: '/education/academic-years',
    option: 'Year one',
  },
  {
    name: 'term of the score sheet',
    open: goto('/students/scores'),
    select: labelled('Term'),
    source: '/education/academic-years/y1',
    option: 'Autumn',
  },
  {
    name: 'group of the score sheet',
    open: goto('/students/scores'),
    select: labelled('Group'),
    source: '/education/groups',
    option: 'Group one',
  },
  {
    name: 'subject of the score sheet',
    open: async (page) => {
      await page.goto('/students/scores');
      await choose(labelled('Group')(page), 'Group one');
    },
    select: labelled('Subject'),
    source: '/score-sheets/subjects',
    option: 'قراءة / Reading',
  },
  {
    name: 'year of an enrolment',
    open: (page) => studentDialog(page, 'Enrol'),
    select: byId('enrol-year'),
    source: '/education/academic-years',
    option: 'Year one',
  },
  {
    name: 'group of an enrolment',
    open: (page) => studentDialog(page, 'Enrol'),
    select: byId('enrol-group'),
    source: '/enrolment-groups',
    option: 'Group one (3/10)',
  },
  {
    name: 'first term of an enrolment',
    open: (page) => studentDialog(page, 'Enrol'),
    select: byId('enrol-term'),
    source: '/education/academic-years/y1',
    option: 'Autumn',
  },
  {
    name: 'term of a move',
    open: (page) => studentDialog(page, 'Move to another group'),
    select: byId('move-term'),
    source: '/education/academic-years/y1',
    option: 'Autumn',
    answers: { '/students/st1/enrolments': [ENROLMENT] },
  },
  {
    name: 'role to list the users of',
    open: goto('/identity/users'),
    select: labelled('Role'),
    source: '/identity/roles',
    option: 'Teacher',
    all: 'All roles',
  },
  {
    name: 'branch to list the users of',
    open: goto('/identity/users'),
    select: labelled('Branch'),
    source: '/organization/branches',
    option: 'Riyadh',
    all: 'All branches',
  },
  {
    name: 'type of the security activity',
    open: goto('/identity/security-activity'),
    select: labelled('Event'),
    source: '/security-events/types',
    option: 'Signed in',
    all: 'All events',
  },
  {
    name: 'city of the branches',
    open: goto('/organization/branches'),
    select: labelled('City'),
    source: '/branches/cities',
    option: 'Jeddah',
    all: 'All cities',
  },
  {
    name: 'year of the groups',
    open: goto('/education/groups'),
    select: labelled('Academic year'),
    source: '/education/academic-years',
    option: 'Year one',
    all: 'All years',
  },
  {
    name: 'nationality of a new student',
    open: goto('/students/new'),
    select: byId('nationalityId'),
    source: '/lists/nationalities',
    option: 'Saudi',
  },
];

/** Answers every call, and hands those for the options of the list to `options`. */
async function simulate(
  page: Page,
  list: List,
  options: (route: Route, json: unknown) => Promise<void>,
): Promise<void> {
  const answers = { ...ANSWERS, ...list.answers };
  const ends = Object.keys(answers).sort((a, b) => b.length - a.length);
  await page.route('**/api/**', (route) => {
    const { pathname } = new URL(route.request().url());
    const end = ends.find((e) => pathname.endsWith(e));
    if (end === list.source) return options(route, answers[end]);
    // The screens read more than their lists need; what is not known here is answered with nothing.
    return route.fulfill({ json: end ? answers[end] : [] });
  });
}

/** Holds the options back until the test lets them go. */
function heldOptions() {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  const answer = async (route: Route, json: unknown) => {
    await held;
    await route.fulfill({ json });
  };
  return { answer, release: () => release() };
}

for (const list of LISTS) {
  test(`one click opens the list while it loads: ${list.name}`, async ({ page }) => {
    const { answer, release } = heldOptions();
    await simulate(page, list, answer);
    await list.open(page);
    // One plain click, as a user does it: `choose` would click again and hide a list that ignores the first one.
    await list.select(page).click();
    await expect(page.getByRole('option')).toHaveText([...(list.all ? [list.all] : []), 'Loading']);

    release();
    const option = page.getByRole('option', { name: list.option, exact: true });
    await expect(option).toBeVisible();
    await option.click();
    await expect(list.select(page)).toContainText(list.option);
  });

  test(`a list that could not be loaded is loaded again: ${list.name}`, async ({ page }) => {
    let fails = true;
    await simulate(page, list, (route, json) =>
      fails ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json }),
    );
    await list.open(page);
    await list.select(page).click();
    await expect(page.getByRole('option')).toHaveText([
      ...(list.all ? [list.all] : []),
      'This could not be loaded.',
    ]);
    await page.keyboard.press('Escape');

    fails = false;
    const field = page.locator('app-list-select').filter({ has: list.select(page) });
    await field.getByRole('button', { name: 'Try again' }).click();
    await choose(list.select(page), list.option, { exact: true });
    await expect(list.select(page)).toContainText(list.option);
  });
}

test('a list that could not be loaded has no accessibility violations', async ({ page }) => {
  const list = LISTS.find((l) => l.source === '/enrolment-groups')!;
  await simulate(page, list, (route) => route.fulfill({ status: 500, json: {} }));
  await list.open(page);
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expectNoViolations(page, 'the enrolment dialog', 'app-list-select');
});

test.describe('in Arabic', () => {
  test.use({ language: 'ar' });

  test('a list says why there is nothing to choose', async ({ page }) => {
    const list = LISTS.find((l) => l.source === '/enrolment-groups')!;
    const { answer, release } = heldOptions();
    await simulate(page, list, answer);
    await page.goto('/students/st1');
    // By its name: a tab that the API allows later would move it.
    await page.getByRole('tab', { name: 'التسجيل الدراسي' }).click();
    await page.locator('app-file-enrolment').getByRole('button').first().click();
    await list.select(page).click();
    await expect(page.getByRole('option')).toHaveText(['جارٍ التحميل']);
    release();
    await expect(page.getByRole('option')).toHaveText(['Group one (ar) (3/10)']);
  });
});

test.describe('a table that could not be loaded', () => {
  test.use({ language: 'ar' });

  for (const width of [1440, 390]) {
    test(`says so in place of its rows, and loads again: ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      let fails = true;
      const students: List = {
        name: 'students',
        open: goto('/students'),
        select: labelled(''),
        source: '/api/v1/students',
        option: '',
        answers: { '/api/v1/students': paged(STUDENT) },
      };
      await simulate(page, students, (route, json) =>
        fails ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json }),
      );
      await students.open(page);
      const table = page.locator('app-data-table');
      await expect(table.getByRole('alert')).toHaveText('تعذّر التحميل.');
      await expect(table.getByRole('table')).toHaveCount(0);
      expect(await faults(page)).toEqual([]);
      await expectNoViolations(page, 'a table that could not be loaded', 'app-data-table');

      fails = false;
      await table.getByRole('button', { name: 'إعادة المحاولة' }).click();
      await expect(table.getByRole('link', { name: 'سامي' })).toBeVisible();
    });
  }
});
