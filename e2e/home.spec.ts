import { Page } from '@playwright/test';
import {
  GUARDIAN_PASSWORD,
  guardianOf,
  overflow,
  signInAsGuardian,
} from './diagnosis/guardian-support';
import { faults } from './design-faults';
import {
  AHMED,
  ApiAs,
  HESSA,
  MOHAMED,
  SARA,
  admin,
  applicant,
  choose,
  code,
  expect,
  expectNoViolations,
  newSession,
  run,
  signIn,
  test,
  uniqueEmail,
} from './support';

const PHONE = { width: 360, height: 740 };
const STAFF_PASSWORD = 'Homepage#2026-pass';

/** A new branch, where nobody works yet. */
const newBranch = async (ahmed: ApiAs, prefix: string, name: string) =>
  ahmed.post<{ id: string }>('/api/v1/organization/branches', {
    ...{ code: code(prefix), city: 'Abha' },
    ...{ nameAr: `فرع ${name} ${run}`, nameEn: `${name} ${run}` },
  });

/** The number beside an entry of the menu. The page behind a phone's closed menu has it too. */
const countOf = (page: Page, route: string) =>
  page.locator(`app-sidebar a[href="${route}"] .badge`);

// Role dashboards: every signed-in user lands on their own home, filled with only what their roles reach.
test('Ahmed lands on the dashboard with every branch', async ({ page }) => {
  await signIn(page, AHMED);
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Welcome');
  await expect(page.getByRole('heading', { name: 'Branches' })).toBeVisible();
  await expect(page.getByText('Needs my action')).toBeVisible();
  await expect(page.locator('app-sidebar').getByRole('link', { name: 'Home' })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('Sara, a branch manager, sees her branch only', async ({ page }) => {
  await signIn(page, SARA);
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Welcome');
});

// The queue home, with the student search. The accessibility specs open the home as Ahmed, who gets the dashboard.
for (const [language, search] of [
  ['en', 'Search'],
  ['ar', 'بحث'],
] as const) {
  test.describe(`the queue home (${language})`, () => {
    test.use({ language });

    test('names the search button and has no WCAG A/AA violations', async ({ page }) => {
      await signIn(page, MOHAMED);
      await expect(page).toHaveURL(/\/home$/);
      await expect(page.locator('form.search')).toBeVisible();
      await expectNoViolations(page, '/home');
      await expect(page.locator('form.search button')).toHaveAccessibleName(search);
    });
  });
}

test.describe('sign-in in Arabic', () => {
  test.use({ language: 'ar' });

  test('the staff tab is called الكوادر', async ({ page }) => {
    await page.goto('/auth/sign-in');
    await expect(page.getByRole('radio', { name: 'الكوادر' })).toBeVisible();
  });
});

/** From the list of users to where their roles are given. */
async function openAccessOf(page: Page, name: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Search' }).fill(name);
  await page.getByRole('main').getByRole('link', { name, exact: true }).click();
  await page.getByRole('tab', { name: 'Access' }).click();
}

test('an administrator sees a branch without a Supervisor, until an appointment is approved', async ({
  page,
  request,
  browser,
}) => {
  const ahmed = await ApiAs.signIn(request, AHMED);
  await newBranch(ahmed, 'HS', 'Supervised');
  const line = (of: Page) =>
    of
      .locator('app-task-row')
      .filter({ hasText: 'Branch without a Supervisor' })
      .filter({ hasText: `Supervised ${run}` });

  // The Platform Administrator sees it too, and no count of students in special education.
  const platform = await newSession(browser);
  await signIn(platform, admin().email, admin().password);
  await expect(line(platform)).toHaveCount(1);
  await expect(line(platform)).not.toContainText('waits');
  await expect(platform.getByRole('main')).not.toContainText('special education');

  await signIn(page, SARA);
  await expect(page.locator('app-home-dashboard, app-home-queue').first()).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('without a Supervisor');

  // Somebody who works nowhere yet. The new branch is not the one Ahmed works in.
  const name = `Appointee ${run}`;
  const { id } = await ahmed.createUser(name, uniqueEmail('home-supervisor'), []);
  const theirs = await newSession(browser);
  await signIn(theirs, AHMED);
  await line(theirs).getByRole('link').first().click();
  await expect(theirs).toHaveURL('/identity/users');
  await expect(theirs.locator('app-branch-switcher button')).toContainText(`Supervised ${run}`);
  await openAccessOf(theirs, name);
  await choose(theirs.getByRole('combobox', { name: 'Role' }), /^Special Education Supervisor/);
  await expect(theirs.getByRole('combobox', { name: 'Branch' })).toContainText(`Supervised ${run}`);
  await theirs.getByRole('button', { name: 'Assign', exact: true }).click();
  const appointment = theirs.locator('app-user-access .waiting');
  await expect(appointment).toContainText('Waiting for the Branch Manager');
  await expect(appointment).toContainText('This branch has no Branch Manager yet');

  // Nobody is Supervisor there yet, and the line says that somebody is appointed.
  await platform.goto('/home');
  await expect(line(platform)).toContainText('Appointment waits for the Branch Manager');

  await ahmed.approveAppointments(id);
  await theirs.reload();
  await theirs.getByRole('tab', { name: 'Access' }).click();
  await expect(theirs.locator('app-user-access .assignments')).toContainText(
    'Special Education Supervisor',
  );
  await expect(appointment).toHaveCount(0);
  for (const administrator of [theirs, platform]) {
    await administrator.goto('/home');
    await expect(administrator.getByRole('heading', { name: 'Branches' })).toBeVisible();
    await expect(line(administrator)).toHaveCount(0);
  }
});

test('an administrator appoints a Head Supervisor from the home page', async ({
  page,
  request,
}) => {
  const ahmed = await ApiAs.signIn(request, AHMED);
  const name = `Head of all ${run}`;
  await ahmed.createUser(name, uniqueEmail('home-head'), []);
  const line = page.locator('app-task-row').filter({ hasText: 'No Head Supervisor appointed' });

  // Other specs appoint one, and may need them: then only what the home page is told first is not real.
  const overview = '**/api/v1/organization/overview';
  await page.route(overview, async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.supervision.hasHeadSupervisor = false;
    await route.fulfill({ response, json });
  });
  await signIn(page, AHMED);
  await line.getByRole('link').first().click();
  await expect(page).toHaveURL('/identity/users');
  await page.unroute(overview);

  await openAccessOf(page, name);
  await choose(page.getByRole('combobox', { name: 'Role' }), /^Head Special Education Supervisor/);
  // The role is for every branch.
  await expect(page.getByRole('combobox', { name: 'Branch' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Assign', exact: true }).click();
  await expect(page.locator('app-user-access .assignments')).toContainText(
    'Head Special Education Supervisor',
  );
  await page.goto('/home');
  await expect(page.getByRole('heading', { name: 'Branches' })).toBeVisible();
  await expect(line).toHaveCount(0);
});

test('an Academic Coordinator opens the list of who has no specialization', async ({
  page,
  request,
}) => {
  const ahmed = await ApiAs.signIn(request, AHMED);
  const branch = await newBranch(ahmed, 'HC', 'Coordinated');
  const email = uniqueEmail('home-coordinator');
  const coordinator = await ahmed.createUser(`Coordinator ${run}`, email, [
    { roleId: await ahmed.roleId('academic_coordinator'), branchId: branch.id },
  ]);
  await ApiAs.replaceTemporaryPassword(
    request,
    email,
    coordinator.temporaryPassword,
    STAFF_PASSWORD,
  );
  const line = page.locator('.without-specialization');

  await signIn(page, email, STAFF_PASSWORD);
  await expect(page.getByText('Needs my action')).toBeVisible();
  await expect(line).toHaveCount(0);

  const teacher = `Homeroom ${run}`;
  const { id } = await ahmed.createUser(teacher, uniqueEmail('home-teacher'), [
    { roleId: await ahmed.roleId('teacher'), branchId: branch.id },
  ]);
  await page.reload();
  await expect(line).toContainText('1 teacher or specialist has no specialization set');
  await line.getByRole('link').click();
  await expect(page).toHaveURL('/education/staff-without-specialization');
  await expectNoViolations(page, 'staff without a specialization');
  await page.getByRole('main').getByRole('link', { name: teacher }).click();
  await expect(page).toHaveURL(`/education/teachers/${id}`);
});

test('a conversation counts for the Supervisor until it is answered, and for the guardian until it is opened', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(120_000);
  const ahmed = await ApiAs.signIn(request, AHMED);
  const studentId = await applicant(ahmed, 'Home');
  const father = await guardianOf(request, ahmed, studentId, 'home-father', 132);
  const guardian = await ApiAs.signIn(request, father.email, GUARDIAN_PASSWORD);
  const hessa = await ApiAs.signIn(request, HESSA);
  const riyadh = await ahmed.branchId('RUH');
  const waiting = async () =>
    (await hessa.get<{ count: number }>(`/api/v1/conversations/branches/${riyadh}/inbox/waiting`))
      .count;
  const before = await waiting();
  const conversation = await guardian.post<{ id: string }>('/api/v1/conversations/questions', {
    ...{ studentId, title: `Home ${run}`, message: 'How was the first day?' },
  });
  expect(await waiting()).toBe(before + 1);

  const answer = `Very well ${run}`;
  await signIn(page, HESSA);
  const inbox = countOf(page, '/conversations/inbox');
  await expect(inbox).toHaveText(String(before + 1));
  await page.goto(`/conversations/${conversation.id}`);
  await page.locator('#reply').fill(answer);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(inbox).toHaveCount(before ? 1 : 0);
  if (before) await expect(inbox).toHaveText(String(before));

  const phone = await newSession(browser, 'ar');
  await phone.setViewportSize(PHONE);
  await signInAsGuardian(phone, father);
  await phone.goto('/home');
  const card = phone.locator('app-child-cards section');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('محادثة فيها رسالة جديدة');
  await expect(phone.getByRole('main')).not.toContainText(answer);
  await expect(countOf(phone, '/conversations')).toHaveText('1');
  expect(await overflow(phone)).toBe(0);
  await expectNoViolations(phone, 'home of a guardian');

  await card.getByRole('group', { name: 'جديد لكم' }).getByRole('link').click();
  await expect(phone).toHaveURL(`/conversations/${conversation.id}`);
  await expect(phone.getByRole('main')).toContainText(answer);
  // At once, on the same page.
  await expect(countOf(phone, '/conversations')).toHaveCount(0);
  await phone.goto('/home');
  await expect(card).toHaveCount(1);
  await expect(card.getByRole('group')).toHaveCount(0);
});

test.describe('a part of the home page that cannot be read', () => {
  test.use({ language: 'ar' });

  for (const { who, width } of [
    { who: AHMED, width: 1440 },
    { who: AHMED, width: 390 },
    { who: MOHAMED, width: 1440 },
    { who: MOHAMED, width: 390 },
  ]) {
    test(`says so in its place, and is read again: ${who}, ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const students = '**/api/v1/students/home';
      await page.route(students, (route) => route.fulfill({ status: 503, json: {} }));
      await signIn(page, who);
      const main = page.getByRole('main');
      const tasks = main.getByText('تعذّر تحميل بعض ما ينتظرك.');
      await expect(tasks).toBeVisible();
      await expect(main).not.toContainText('لا شيء بانتظارك');
      expect(await faults(page)).toEqual([]);
      await expectNoViolations(page, 'a home page with a part that failed');

      await page.unroute(students);
      await main.getByRole('button', { name: 'إعادة المحاولة' }).first().click();
      await expect(tasks).toHaveCount(0);
      await expect(main.getByRole('alert')).toHaveCount(0);
    });
  }
});
