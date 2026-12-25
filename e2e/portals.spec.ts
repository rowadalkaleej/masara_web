import AxeBuilder from '@axe-core/playwright';
import { APIRequestContext, Browser, Page } from '@playwright/test';
import { AHMED, ApiAs, expect, newSession, run, signIn, test } from './support';

/**
 * Staff who are guardians too (issue 129): one account, two portals. Noura teaches in a branch of her own and her child
 * studies in Jeddah. Hind only teaches; Khaled is only a guardian. Every name and number here is made up.
 */
const STUDENTS = '/api/v1/students';
const PASSWORD = 'Portal#2026-pass';

const NOURA = `noura.${run}@demo.masara.local`;
const HIND = `hind.${run}@demo.masara.local`;

interface World {
  workId: string;
  childBranchId: string;
  studentId: string;
  studentNumber: string;
  phone: string;
}

let world: World;

/** Ten digits of this run, so ID numbers and phones stay unique against the same database. */
function digits(offset: number): string {
  return String((Date.now() + offset) % 1_000_000_000).padStart(9, '0');
}

const switcher = (page: Page) => page.locator('app-portal-switcher button');
const menu = (page: Page, name: string) =>
  page.locator('app-sidebar').getByRole('link', { name, exact: true });

async function switchPortal(page: Page, name: string): Promise<void> {
  await switcher(page).click();
  await page.getByRole('menuitem', { name }).click();
  await expect(switcher(page)).toContainText(name);
}

/** The branch the page works in, as the API is told. */
async function branchAfter(page: Page, act: () => Promise<unknown>): Promise<string | undefined> {
  const [request] = await Promise.all([
    page.waitForRequest((r) => r.url().includes('/notifications/') && !!r.headers()['x-branch-id']),
    act(),
  ]);
  return request.headers()['x-branch-id'];
}

async function signInByPhone(page: Page, phone: string): Promise<void> {
  await page.goto('/auth/sign-in');
  await page.getByRole('radio', { name: 'Parents' }).click();
  await page.locator('#phone').fill(phone);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('button[type=submit]').click();
  await expect(page).not.toHaveURL(/\/auth\/sign-in/);
}

/** The switch only: the rest of the page has its own checks. */
async function expectNoViolations(page: Page, where: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .include('app-portal-switcher')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const found = results.violations.map(
    (v) => `${where}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(' ')}`,
  );
  expect(found, found.join('\n')).toEqual([]);
}

test.beforeAll(async ({ playwright }) => {
  const request = await playwright.request.newContext({
    baseURL: process.env['E2E_BASE_URL'] ?? 'http://localhost:4200',
  });
  const ahmed = await ApiAs.signIn(request, AHMED);
  const work = await ahmed.post<{ id: string }>('/api/v1/organization/branches', {
    code: `P${run}`.toUpperCase().slice(0, 20),
    nameAr: `فرع البوابات ${run}`,
    nameEn: `Portals ${run}`,
    city: 'Riyadh',
  });
  const childBranchId = await ahmed.branchId('JED');
  const teacher = await ahmed.roleId('teacher');
  const phone = `05${digits(21).slice(1)}`;

  const people: Record<string, string> = {};
  for (const [email, name, phoneNumber] of [
    [NOURA, `Noura ${run}`, phone],
    [HIND, `Hind ${run}`, null],
  ] as const) {
    const made = await ahmed.post<{ user: { id: string }; temporaryPassword: string }>(
      '/api/v1/identity/users',
      {
        fullName: name,
        email,
        phoneNumber,
        preferredLanguage: 'en',
        assignments: [{ roleId: teacher, branchId: work.id }],
        sendInvitation: false,
      },
    );
    people[email] = made.user.id;
    const self = await ApiAs.signIn(request, email, made.temporaryPassword);
    await self.send('post', '/api/v1/identity/auth/change-password', {
      currentPassword: made.temporaryPassword,
      newPassword: PASSWORD,
    });
  }

  const nationalities = await ahmed.get<{ id: string; code: string }[]>(
    `${STUDENTS}/lists/nationalities`,
  );
  const student = await ahmed.post<{ id: string; studentNumber: string }>(STUDENTS, {
    branchId: childBranchId,
    student: {
      nameAr: { first: 'ريم', father: 'خالد', grandfather: 'محمد', family: `البوابات ${run}` },
      nameEn: { first: 'Reem', father: 'Khaled', grandfather: 'Mohammed', family: `Portal ${run}` },
      gender: 'Female',
      nationalityId: nationalities.find((n) => n.code === 'SA')!.id,
      idType: 'NationalId',
      idNumber: `2${digits(22)}`,
      dateOfBirth: '2016-03-10',
      primaryLanguage: 'Arabic',
    },
  });
  await ahmed.post(`${STUDENTS}/${student.id}/parents`, {
    userId: people[NOURA],
    link: { relation: 'Mother', hasAccess: true },
  });
  world = {
    workId: work.id,
    childBranchId,
    studentId: student.id,
    studentNumber: student.studentNumber,
    phone,
  };
  await request.dispose();
});

test('each portal has its own branch, home page and menu, and a reload keeps the last one', async ({
  page,
}) => {
  await signIn(page, NOURA, PASSWORD);
  await expect(page).toHaveURL(/\/home$/);
  await expect(switcher(page)).toContainText('Staff portal');
  await expect(menu(page, 'Students')).toBeVisible();
  await expect(menu(page, 'My children')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'My children' })).toHaveCount(0);
  // One branch: nothing to choose, and it is where she works.
  await expect(page.locator('app-branch-switcher button')).toHaveCount(0);
  expect(await branchAfter(page, () => page.reload())).toBe(world.workId);

  await switchPortal(page, 'Guardian portal');
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole('heading', { name: 'My children' })).toBeVisible();
  await expect(menu(page, 'My children')).toBeVisible();
  await expect(menu(page, 'My conversations')).toBeVisible();
  await expect(menu(page, 'Students')).toHaveCount(0);

  expect(await branchAfter(page, () => page.reload())).toBe(world.childBranchId);
  await expect(switcher(page)).toContainText('Guardian portal');
  await expect(page.getByRole('heading', { name: 'My children' })).toBeVisible();

  await switchPortal(page, 'Staff portal');
  await expect(page.getByRole('heading', { name: 'My children' })).toHaveCount(0);
  await expect(menu(page, 'Students')).toBeVisible();
});

test('the sign-in tab decides the portal, over the last one used on the device', async ({
  page,
}) => {
  await signInByPhone(page, world.phone);
  await expect(switcher(page)).toContainText('Guardian portal');
  await expect(page.getByRole('heading', { name: 'My children' })).toBeVisible();

  await page.locator('app-header button.user').click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/auth\/sign-in/);
  await signIn(page, NOURA, PASSWORD);
  await expect(switcher(page)).toContainText('Staff portal');
});

test('a notification about her child, opened in the Staff portal, moves to the Guardian portal', async ({
  page,
}) => {
  await signIn(page, NOURA, PASSWORD);
  await expect(switcher(page)).toContainText('Staff portal');
  await page.getByRole('button', { name: /Notifications, \d+ unread/ }).click();
  await page.getByRole('menuitem', { name: 'Welcome to Masara' }).click();

  await expect(page).toHaveURL(new RegExp(`/my-children/${world.studentId}$`));
  await expect(switcher(page)).toContainText('Guardian portal');
  await expect(page.getByText(world.studentNumber).first()).toBeVisible();
});

test('a page of the other portal, opened by its address, switches first', async ({ page }) => {
  // Signed out: the page is still where she ends up after signing in.
  await page.goto('/my-children');
  await expect(page).toHaveURL(/\/auth\/sign-in\?returnUrl=/);
  await page.locator('#email').fill(NOURA);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('button[type=submit]').click();
  await expect(page).toHaveURL(/\/my-children$/);
  await expect(switcher(page)).toContainText('Guardian portal');
  await expect(page.getByText(world.studentNumber)).toBeVisible();

  await page.goto('/students');
  await expect(page).toHaveURL(/\/students$/);
  await expect(switcher(page)).toContainText('Staff portal');
  await expect(page.locator('app-page-header h1')).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/my-children$/);
  await expect(switcher(page)).toContainText('Guardian portal');
});

test('whoever has one kind of role sees no switch', async ({ page, browser, request }) => {
  await signIn(page, HIND, PASSWORD);
  await expect(menu(page, 'Students')).toBeVisible();
  await expect(switcher(page)).toHaveCount(0);
  await page.goto('/my-children');
  await expect(page).toHaveURL(/\/forbidden/);

  const other = await guardianOnly(browser, request);
  await expect(menu(other, 'My children')).toBeVisible();
  await expect(switcher(other)).toHaveCount(0);
  await other.goto('/students');
  await expect(other).toHaveURL(/\/forbidden/);
  await other.context().close();
});

/** Khaled, the child's father: made as a guardian, who sets his password from the link an administrator makes. */
async function guardianOnly(browser: Browser, request: APIRequestContext): Promise<Page> {
  const ahmed = await ApiAs.signIn(request, AHMED);
  const phone = `05${digits(31).slice(1)}`;
  const father = await ahmed.post<{ userId: string }>(`${STUDENTS}/${world.studentId}/parents`, {
    parent: {
      email: `khaled.${run}@parents.test`,
      phone,
      gender: 'Male',
      nationalId: `1${digits(32)}`,
      person: {
        firstNameAr: 'خالد',
        fatherNameAr: 'محمد',
        familyNameAr: `البوابات ${run}`,
        idType: 'NationalId',
      },
    },
    link: { relation: 'Father', hasAccess: true },
  });
  const reset = await ahmed.post<{ temporaryPassword: string }>(
    `/api/v1/identity/users/${father.userId}/reset-password`,
    { sendLink: false },
  );
  const self = await ApiAs.signIn(request, `khaled.${run}@parents.test`, reset.temporaryPassword);
  await self.send('post', '/api/v1/identity/auth/change-password', {
    currentPassword: reset.temporaryPassword,
    newPassword: PASSWORD,
  });
  const page = await newSession(browser);
  await signInByPhone(page, phone);
  return page;
}

test.describe('in Arabic, on a phone', () => {
  test.use({ language: 'ar', viewport: { width: 360, height: 740 } });

  test('the switch is there, named in Arabic, and nothing runs off the screen', async ({
    page,
  }) => {
    await signIn(page, NOURA, PASSWORD);
    await expect(switcher(page)).toHaveAccessibleName('بوابة الكوادر, تبديل البوابة');
    await expectNoViolations(page, 'ar staff home');
    await switcher(page).click();
    await page.getByRole('menuitem', { name: 'بوابة ولي الأمر' }).click();
    await expect(switcher(page)).toHaveAccessibleName('بوابة ولي الأمر, تبديل البوابة');
    await expectNoViolations(page, 'ar guardian home');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
});

// Last: it closes Noura's only work branch.
test('without a work branch the Staff portal says so, and the Guardian portal still opens', async ({
  page,
  request,
}) => {
  await signIn(page, NOURA, PASSWORD);
  await expect(switcher(page)).toContainText('Staff portal');
  const ahmed = await ApiAs.signIn(request, AHMED);
  await ahmed.send('post', `/api/v1/organization/branches/${world.workId}/deactivate`, {});

  await signIn(await signedOut(page), NOURA, PASSWORD);
  await expect(page.getByText('No branch available')).toBeVisible();
  await expect(switcher(page)).toContainText('Staff portal');

  await switchPortal(page, 'Guardian portal');
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole('heading', { name: 'My children' })).toBeVisible();
  await page.goto(`/my-children/${world.studentId}`);
  await expect(page.getByText(world.studentNumber).first()).toBeVisible();
});

/** The same device with no session. What the app remembers there stays. */
async function signedOut(page: Page): Promise<Page> {
  await page.context().clearCookies();
  return page;
}
