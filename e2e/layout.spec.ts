import { AHMED, ApiAs, expect, run, signIn, test } from './support';

// The shell on a phone: the sidebar is a drawer behind the top bar's menu button.
test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('the menu button opens the navigation, and choosing a page closes it', async ({ page }) => {
    await signIn(page, AHMED);
    const toggle = page.locator('#nav-toggle');
    const users = page.locator('app-sidebar').getByRole('link', { name: 'Users' });

    await expect(users).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('app-sidebar a').first()).toBeFocused();

    await users.click();
    await expect(page).toHaveURL(/\/identity\/users/);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(users).toBeHidden();

    await toggle.click();
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    await expect(users).toBeHidden();
  });

  test.describe('in Arabic', () => {
    test.use({ language: 'ar' });

    test('the drawer opens from the right', async ({ page }) => {
      await signIn(page, AHMED);
      await page.locator('#nav-toggle').click();
      const drawer = page.locator('app-sidebar');
      await expect
        .poll(async () => {
          const box = await drawer.boundingBox();
          return box ? Math.round(box.x + box.width) : null;
        })
        .toBe(390);
    });
  });
});

// Issue 140: a teacher (one portal) of two branches with long names. The names are made up.
test.describe('on a small phone, in a branch with a long name', () => {
  const email = `long.names.${run}@demo.masara.local`;
  const password = 'Layout#2026-pass';
  const names = {
    en: `North Riyadh Special Education Centre ${run}`,
    ar: `مركز شمال الرياض للتربية الخاصة ${run}`,
  };

  test.beforeAll(async ({ playwright }) => {
    const request = await playwright.request.newContext({
      baseURL: process.env['E2E_BASE_URL'] ?? 'http://localhost:4200',
    });
    const ahmed = await ApiAs.signIn(request, AHMED);
    const roleId = await ahmed.roleId('teacher');
    const assignments: { roleId: string; branchId: string }[] = [];
    // The same name twice, so that it does not matter in which one the teacher starts.
    for (const prefix of ['L', 'M']) {
      const branch = await ahmed.post<{ id: string }>('/api/v1/organization/branches', {
        code: `${prefix}${run}`.toUpperCase().slice(0, 20),
        nameAr: `${names.ar} ${prefix}`,
        nameEn: `${names.en} ${prefix}`,
        city: 'Riyadh',
      });
      assignments.push({ roleId, branchId: branch.id });
    }
    const { temporaryPassword } = await ahmed.createUser(`Huda ${run}`, email, assignments);
    const self = await ApiAs.signIn(request, email, temporaryPassword);
    await self.send('post', '/api/v1/identity/auth/change-password', {
      currentPassword: temporaryPassword,
      newPassword: password,
    });
    await request.dispose();
  });

  for (const language of ['en', 'ar'] as const) {
    test.describe(`in ${language === 'en' ? 'English' : 'Arabic'}`, () => {
      test.use({ language, viewport: { width: 360, height: 740 } });

      test('the name is cut to the room left, and nothing runs off the screen', async ({
        page,
      }) => {
        await signIn(page, email, password);
        const switcher = page.locator('app-branch-switcher button');
        // Screen readers get all of it.
        await expect(switcher).toHaveAccessibleName(new RegExp(`^${names[language]} [LM], `));
        await expect(page.locator('app-portal-switcher button')).toHaveCount(0);
        await expect(page.locator('app-notification-bell button')).toBeVisible();
        await page.evaluate(() => document.fonts.ready);

        const name = await switcher.locator('.name').evaluate((e) => ({
          room: e.clientWidth,
          needed: e.scrollWidth,
          ending: getComputedStyle(e).textOverflow,
        }));
        expect(name.ending).toBe('ellipsis');
        expect(name.needed).toBeGreaterThan(name.room);
        // Some letters are still there, not only the icon.
        expect(name.room).toBeGreaterThan(30);

        const buttons = page.locator('app-header button');
        await expect(buttons).toHaveCount(5);
        for (const button of await buttons.all()) {
          const box = (await button.boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(360);
        }
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBe(0);
      });
    });
  }
});

test('on a desktop the sidebar stays open and there is no menu button', async ({ page }) => {
  await signIn(page, AHMED);
  await expect(page.locator('#nav-toggle')).toHaveCount(0);
  await expect(page.locator('app-sidebar').getByRole('link', { name: 'Users' })).toBeVisible();
});
