import { AHMED, ApiAs, code, expect, run, signIn, test } from './support';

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
  const both = `long.names.both.${run}@demo.masara.local`;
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
        code: code(`L${prefix}`),
        nameAr: `${names.ar} ${prefix}`,
        nameEn: `${names.en} ${prefix}`,
        city: 'Riyadh',
      });
      assignments.push({ roleId, branchId: branch.id });
    }
    const { temporaryPassword } = await ahmed.createUser(`Huda ${run}`, email, assignments);
    await ApiAs.replaceTemporaryPassword(request, email, temporaryPassword, password);

    const noura = await ahmed.createUser(`Noura ${run}`, both, assignments);
    await ApiAs.replaceTemporaryPassword(request, both, noura.temporaryPassword, password);
    const students = '/api/v1/students';
    const nationalities = await ahmed.get<{ id: string; code: string }[]>(
      `${students}/lists/nationalities`,
    );
    const child = await ahmed.post<{ id: string }>(students, {
      branchId: await ahmed.branchId('JED'),
      student: {
        nameAr: { first: 'ريم', father: 'خالد', grandfather: 'محمد', family: `الشريط ${run}` },
        nameEn: { first: 'Reem', father: 'Khaled', grandfather: 'Mohammed', family: `Bar ${run}` },
        gender: 'Female',
        nationalityId: nationalities.find((n) => n.code === 'SA')!.id,
        idType: 'NationalId',
        idNumber: `2${String((Date.now() + 44) % 1_000_000_000).padStart(9, '0')}`,
        dateOfBirth: '2016-03-10',
        primaryLanguage: 'Arabic',
      },
    });
    await ahmed.post(`${students}/${child.id}/parents`, {
      userId: noura.id,
      link: { relation: 'Mother', hasAccess: true },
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

  // Issue 144: Noura is a teacher in both branches and a guardian of a child.
  for (const language of ['en', 'ar'] as const) {
    test.describe(`with both portals, in ${language === 'en' ? 'English' : 'Arabic'}`, () => {
      test.use({ language });

      test('nothing runs off the screen at any width', async ({ page }) => {
        await signIn(page, both, password);
        const branch = page.locator('app-branch-switcher button');
        const portal = page.locator('app-portal-switcher button');
        await expect(page.locator('app-notification-bell button')).toBeVisible();
        await page.evaluate(() => document.fonts.ready);

        // 560 px is the last width of the phone layout. From 1024 px the sidebar takes its part.
        for (const width of [320, 360, 560, 561, 600, 714, 760, 1023, 1024]) {
          await page.setViewportSize({ width, height: 740 });
          await expect(page.locator('#nav-toggle')).toHaveCount(width < 1024 ? 1 : 0);
          await expect(branch).toHaveAccessibleName(new RegExp(`^${names[language]} [LM], `));
          await expect(portal).toHaveAccessibleName(
            language === 'en' ? /^Staff portal, / : /^بوابة الكوادر, /,
          );
          const over = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          );
          expect.soft(over, `the page at ${width} px`).toBe(0);
          const buttons = page.locator('app-header button');
          await expect(buttons).toHaveCount(width < 1024 ? 6 : 5);
          for (const button of await buttons.all()) {
            const box = (await button.boundingBox())!;
            const label = `${(await button.getAttribute('class'))!} at ${width} px`;
            expect.soft(box.x, label).toBeGreaterThanOrEqual(0);
            expect.soft(box.x + box.width, label).toBeLessThanOrEqual(width);
          }
          const avatar = await page.locator('app-header .avatar').boundingBox();
          expect.soft(avatar!.width, `the avatar at ${width} px`).toBe(36);
          if (width > 560) {
            const room = await branch.locator('.name').evaluate((e) => e.clientWidth);
            expect.soft(room, `the branch name at ${width} px`).toBeGreaterThan(30);
          }
        }
      });
    });
  }
});

test('on a desktop the sidebar stays open and there is no menu button', async ({ page }) => {
  await signIn(page, AHMED);
  await expect(page.locator('#nav-toggle')).toHaveCount(0);
  await expect(page.locator('app-sidebar').getByRole('link', { name: 'Users' })).toBeVisible();
});
