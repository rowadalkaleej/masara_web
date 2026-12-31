import { Page, Route } from '@playwright/test';
import { faults } from './design-faults';
import { expect, test } from './support';

const BRANCH = 'b1';
const YEAR = 'y1';

/** The answers that the assignments screen needs, by the end of the address. This spec needs no running API. */
const ANSWERS: Record<string, unknown> = {
  '/me/permissions': {
    branchId: BRANCH,
    permissions: [
      'education.structure.view',
      'education.assignments.view',
      'education.assignments.manage',
    ],
    portal: 'staff',
    portals: ['staff'],
    isGuardian: false,
  },
  '/me/branches': [
    { id: BRANCH, code: 'RUH', nameAr: 'الرياض', nameEn: 'Riyadh', isActive: true, roles: [] },
  ],
  '/me/special-education-scope': { isHeadSupervisor: false, supervisorBranches: [] },
  '/settings/effective': {},
  '/notifications/me': { unreadCount: 0, page: { items: [] } },
  '/education/academic-years': [
    {
      id: YEAR,
      nameAr: 'عام',
      nameEn: 'Year',
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      status: 'Active',
    },
  ],
  '/grade-subjects/terms': [
    {
      id: 't1',
      academicYearId: YEAR,
      yearNameAr: 'عام',
      yearNameEn: 'Year',
      nameAr: 'الفصل الأول',
      nameEn: 'First term',
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      isCurrent: true,
    },
  ],
  '/assignments/coverage': {
    academicYearId: YEAR,
    termId: 't1',
    unassigned: 1,
    rows: [
      {
        kind: 'Subject',
        gradeSubjectId: 'gs1',
        gradeId: 'g1',
        subjectId: 's1',
        groupId: null,
        lead: null,
        coTeachers: [],
      },
    ],
  },
  [`/branches/${BRANCH}/assignments`]: [],
  '/education/groups': { items: [], totalCount: 0 },
  '/grades/lookup': [],
  '/subjects/lookup': [],
  '/students/home': {
    branches: [],
    grades: [],
    myStudents: null,
    teaching: [],
    yearResultsWaiting: [],
  },
  '/education/home': { academicYearId: null, branches: [] },
};

const NOURA = {
  userId: 'u2',
  fullName: 'نورة',
  fullNameEn: 'Noura',
  employeeCode: 'T-1',
  isSpecialized: true,
};
const SOUAD = {
  userId: 'u3',
  fullName: 'سعاد',
  fullNameEn: 'Souad',
  employeeCode: 'T-2',
  isSpecialized: false,
};

const unexpected: string[] = [];

async function simulate(page: Page, teachers: (route: Route) => Promise<void>): Promise<void> {
  await page.route('**/api/**', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith('/auth/refresh')) {
      return route.fulfill({
        json: {
          accessToken: 't',
          expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
          user: { id: 'u1', fullName: 'Sara', email: 'sara@demo.masara.local' },
          sessionEndsInSeconds: 3600,
          activityExtendsSession: true,
        },
      });
    }
    if (pathname.endsWith('/teachers/lookup')) return teachers(route);
    const known = Object.keys(ANSWERS).find((end) => pathname.endsWith(end));
    if (known) return route.fulfill({ json: ANSWERS[known] });
    unexpected.push(`${route.request().method()} ${pathname}`);
    return route.fulfill({ status: 501, json: {} });
  });
}

test.setTimeout(30_000);
test.beforeEach(() => {
  unexpected.length = 0;
});
test.afterEach(() => {
  expect(unexpected, 'calls that this spec does not simulate').toEqual([]);
});

/** Holds the answer back until the test lets it go. */
function heldAnswer(teachers: unknown[]) {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  const answer = async (route: Route) => {
    await held;
    await route.fulfill({ json: teachers });
  };
  return { answer, release: () => release() };
}

test('a teacher can be chosen when the list was opened before it had loaded', async ({ page }) => {
  await simulate(page, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.fulfill({ json: [NOURA] });
  });
  await page.goto('/education/assignments');
  await page.getByRole('button', { name: 'Assign a teacher' }).click();

  // One plain click, as a user does it: `choose` would click again and hide a list that ignores the first one.
  await page.locator('#a-teacher').click();
  const teacher = page.getByRole('option', { name: /Noura/ });
  await expect(teacher).toBeVisible({ timeout: 3000 });
  await teacher.click();
  await expect(page.locator('#a-teacher')).toContainText('Noura');
});

for (const { language, assign, loading, name } of [
  { language: 'en', assign: 'Assign a teacher', loading: 'Loading', name: /Noura/ },
  { language: 'ar', assign: 'إسناد معلم', loading: 'جارٍ التحميل', name: /نورة/ },
] as const) {
  test.describe(`a list opened early (${language})`, () => {
    test.use({ language });

    test('says that the teachers are still loading', async ({ page }) => {
      const { answer, release } = heldAnswer([NOURA]);
      await simulate(page, answer);
      await page.goto('/education/assignments');
      await page.getByRole('button', { name: assign }).click();

      await page.locator('#a-teacher').click();
      await expect(page.getByRole('option', { name: loading })).toBeVisible({ timeout: 3000 });
      const status = page.getByRole('dialog').getByRole('status');
      await expect(status).toHaveText(loading);

      release();
      await expect(page.getByRole('option', { name })).toBeVisible();
      await expect(page.getByRole('option', { name: loading })).toHaveCount(0);
      await expect(status).toBeEmpty();
    });

    test('is in a dialog that keeps the design rules', async ({ page }) => {
      await simulate(page, (route) => route.fulfill({ json: [NOURA] }));
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/education/assignments');
        await page.getByRole('button', { name: assign }).click();
        await expect(page.locator('#a-note')).toBeVisible();
        expect(await faults(page), `at ${width} px`).toEqual([]);
      }
    });
  });
}

test('the arrow keys used while the list loads do not skip the first teacher', async ({ page }) => {
  const { answer, release } = heldAnswer([NOURA, SOUAD]);
  await simulate(page, answer);
  await page.goto('/education/assignments');
  await page.getByRole('button', { name: 'Assign a teacher' }).click();

  const list = page.locator('#a-teacher');
  await list.press('Enter');
  await expect(list).toHaveAttribute('aria-expanded', 'true', { timeout: 3000 });
  await list.press('ArrowDown');
  release();
  await expect(page.getByRole('option', { name: /Noura/ })).toBeVisible();
  await list.press('Enter');
  await expect(list).toHaveAttribute('aria-expanded', 'false');
  await expect(list).toContainText('Noura');
});
