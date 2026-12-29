import { Page, Route } from '@playwright/test';
import { expect, test } from './support';

// Issue 166: the top bar of someone with one portal, a long name and a branch with a long name. The API is simulated, so
// this spec needs none. The names are made up.
const PERSON = {
  en: 'Abdulrahman Abdulaziz Al-Mutairi',
  ar: 'عبدالرحمن بن عبدالعزيز بن محمد المطيري',
};
const BRANCH = {
  en: 'North Riyadh Special Education Centre',
  ar: 'مركز شمال الرياض للتربية الخاصة والتأهيل',
};
const SHORT_BRANCH = { en: 'Riyadh', ar: 'الرياض' };
/** 560 px is the last width of the phone layout. From 1024 px the sidebar takes its part. */
const WIDTHS = [320, 360, 560, 561, 600, 720, 721, 1023, 1024];

const role = { id: 'r1', nameAr: 'معلم', nameEn: 'Teacher', systemKey: 'teacher' };
const branchesNamed = (name: { ar: string; en: string }) =>
  ['L', 'M'].map((letter) => ({
    id: `branch-${letter}`,
    code: `B${letter}`,
    nameAr: name.ar,
    nameEn: name.en,
    isActive: true,
    roles: [role],
  }));

/** Answers the calls of the shell. Any other call is refused and noted, for the test to fail on. */
async function simulateApi(page: Page, fullName: string, branchName = BRANCH): Promise<string[]> {
  const unknown: string[] = [];
  const branches = branchesNamed(branchName);
  const answers: Record<string, unknown> = {
    '/api/v1/identity/auth/refresh': {
      accessToken: 't1',
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      user: { id: 'u1', fullName, email: 'long.name@demo.masara.local' },
    },
    '/api/v1/identity/me/branches': branches,
    '/api/v1/identity/me/permissions': {
      branchId: branches[0].id,
      permissions: [],
      portal: 'staff',
      portals: ['staff'],
      isGuardian: false,
    },
    '/api/v1/configuration/settings/effective': {},
    // The sidebar asks these: for its counts, and whether the person is a Supervisor.
    '/api/v1/students/home': null,
    '/api/v1/education/home': null,
    '/api/v1/identity/me/special-education-scope': {
      isHeadSupervisor: false,
      supervisorBranches: [],
    },
    // The home page of someone who may be on a care team.
    '/api/v1/diagnosis/sections/mine': [],
    '/api/v1/iep/pending-objectives/mine': [],
    '/api/v1/iep/accommodations/mine': [],
    '/api/v1/iep/sessions/mine': { items: [], totalCount: 0 },
    '/api/v1/iep/sessions/mine/needing-action': { items: [], totalCount: 0 },
    '/api/v1/iep/sessions/mine/today': {
      ...{ today: null, left: 0, sessions: [], running: null, leftOpen: [], done: [] },
    },
    '/api/v1/iep/attention-list/mine': { items: [] },
    '/api/v1/diagnosis/care-team/my-students': { items: [], totalCount: 0 },
    // Whether the sidebar has the conversations they were added to.
    '/api/v1/conversations/added': { items: [], totalCount: 0 },
    '/api/v1/notifications/me': { unreadCount: 0, page: { items: [] } },
  };
  await page.route('**/api/**', (route: Route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname in answers) return route.fulfill({ json: answers[pathname] });
    unknown.push(`${route.request().method()} ${pathname}`);
    return route.fulfill({ status: 501, json: { code: 'test.not_simulated' } });
  });
  return unknown;
}

for (const language of ['en', 'ar'] as const) {
  test.describe(`with one portal, in ${language === 'en' ? 'English' : 'Arabic'}`, () => {
    test.use({ language });

    test('long names never push the top bar off the screen', async ({ page }) => {
      const unknown = await simulateApi(page, PERSON[language]);
      // A page with no calls of its own: only the shell is measured.
      await page.goto('/forbidden');
      const branch = page.locator('app-branch-switcher button');
      await expect(branch).toBeVisible();
      await expect(page.locator('app-notification-bell button')).toBeVisible();
      await expect(page.locator('app-portal-switcher button')).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);

      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 740 });
        await expect(page.locator('#nav-toggle')).toHaveCount(width < 1024 ? 1 : 0);
        const over = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect.soft(over, `the page is too wide at ${width} px`).toBe(0);
        const buttons = page.locator('app-header button');
        await expect(buttons).toHaveCount(width < 1024 ? 5 : 4);
        for (const button of await buttons.all()) {
          const box = (await button.boundingBox())!;
          const label = `${(await button.getAttribute('class'))!} at ${width} px`;
          expect.soft(box.x, label).toBeGreaterThanOrEqual(0);
          expect.soft(box.x + box.width, label).toBeLessThanOrEqual(width);
        }
        // Cut on one line, with some letters left. Up to 560 px the person's name is out of sight on purpose.
        const names = [branch.locator('.name'), page.locator('app-header .user-name')];
        for (const name of width > 560 ? names : names.slice(0, 1)) {
          const text = await name.evaluate((e) => ({
            room: e.clientWidth,
            needed: e.scrollWidth,
            lines: Math.round(
              e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight),
            ),
            ending: getComputedStyle(e).textOverflow,
          }));
          const which = `${(await name.getAttribute('class'))!} at ${width} px`;
          expect.soft(text.lines, `lines of ${which}`).toBe(1);
          expect.soft(text.ending, `ending of ${which}`).toBe('ellipsis');
          expect.soft(text.room, `room of ${which}`).toBeGreaterThan(30);
          if (width === 561) expect.soft(text.needed, which).toBeGreaterThan(text.room);
        }
        // Screen readers get all of both.
        await expect(branch).toHaveAccessibleName(new RegExp(`^${BRANCH[language]}, `));
        await expect(page.locator('app-header button.user')).toHaveAccessibleName(PERSON[language]);
      }
      expect(unknown, 'calls that are not simulated').toEqual([]);
    });

    test('a short branch name is shown in full: the name of the person gives way', async ({
      page,
    }) => {
      // Twice the name: longer than any room there is on a tablet.
      const unknown = await simulateApi(
        page,
        `${PERSON[language]} ${PERSON[language]}`,
        SHORT_BRANCH,
      );
      await page.goto('/forbidden');
      const branch = page.locator('app-branch-switcher .name');
      await expect(branch).toHaveText(SHORT_BRANCH[language]);
      await page.evaluate(() => document.fonts.ready);
      for (const width of WIDTHS.filter((w) => w > 560)) {
        await page.setViewportSize({ width, height: 740 });
        await expect(page.locator('#nav-toggle')).toHaveCount(width < 1024 ? 1 : 0);
        const cut = await branch.evaluate((e) => e.scrollWidth - e.clientWidth);
        expect.soft(cut, `the branch name is cut at ${width} px`).toBe(0);
        const over = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect.soft(over, `the page is too wide at ${width} px`).toBe(0);
      }
      expect(unknown, 'calls that are not simulated').toEqual([]);
    });
  });
}
