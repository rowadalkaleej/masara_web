import { Page } from '@playwright/test';
import {
  AHMED,
  ApiAs,
  admin,
  asHeadSupervisor,
  code,
  expect,
  expectNoViolations,
  newSession,
  run,
  signIn,
  test,
} from './support';

/** Opens a page and scans it. Someone without its permission is sent to /forbidden, which would be scanned instead. */
async function scan(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.locator('main h1').first().waitFor();
  await expect(page.locator('main :is(mat-progress-bar, app-skeleton)')).toHaveCount(0);
  await page.waitForTimeout(300);
  await expect(page).toHaveURL((url) => url.pathname === path);
  await expectNoViolations(page, path);
}

// W6 and WO4 accessibility passes: no WCAG 2.1 A/AA violations on the Identity and Organization screens,
// in both directions.
const screens = [
  '/identity/users',
  '/identity/users/new',
  '/home',
  '/identity/roles',
  '/identity/roles/new',
  '/identity/security-activity',
  '/me',
  '/me/sessions',
  '/me/password',
  '/organization',
  '/organization/branches',
  '/organization/branches/new',
];

for (const language of ['en', 'ar'] as const) {
  test.describe(`accessibility (${language})`, () => {
    test.use({ language });

    test('Identity and Organization screens have no WCAG A/AA violations', async ({ page }) => {
      await signIn(page, AHMED);
      for (const path of screens) await scan(page, path);

      // Details pages, reached the way a person would.
      await page.goto('/identity/users?search=sara');
      await page.getByRole('row').nth(1).getByRole('link').first().click();
      await page.getByRole('tab').nth(1).click();
      await expect(page.locator('main h1')).toBeVisible();
      await expectNoViolations(page, 'user details');

      await page.goto('/identity/roles');
      await page.getByRole('row').nth(1).getByRole('link').first().click();
      await expect(page.locator('main h1')).toBeVisible();
      await expectNoViolations(page, 'role details');

      await page.goto('/organization/branches');
      await page.getByRole('row').nth(1).getByRole('link').first().click();
      await expect(page.locator('main h1')).toBeVisible();
      await expectNoViolations(page, 'branch details');
      for (const tab of [1, 3]) {
        await page.getByRole('tab').nth(tab).click();
        await page.waitForTimeout(300);
        await expectNoViolations(page, `branch details tab ${tab}`);
      }
      await page.getByRole('tab').first().click();
      await page.locator('.manager button').click();
      await page.getByRole('dialog').waitFor();
      await page.waitForTimeout(500); // the dialog fades in; scan it once fully shown
      await expectNoViolations(page, 'manager dialog');
      await page.keyboard.press('Escape');
    });
  });
}

// WC4 accessibility pass: the three settings levels, an open editor and the history, in both directions.
for (const language of ['en', 'ar'] as const) {
  test.describe(`configuration accessibility (${language})`, () => {
    test.use({ language });

    test('Configuration screens have no WCAG A/AA violations', async ({
      page,
      browser,
      request,
    }) => {
      const riyadh = await (await ApiAs.signIn(request, AHMED)).branchId('RUH');
      await signIn(page, AHMED);
      for (const path of [
        '/configuration',
        '/configuration/settings/global',
        `/configuration/settings/branches/${riyadh}`,
        '/configuration/history',
      ]) {
        await scan(page, path);
      }

      await page.goto('/configuration/settings/global');
      await page.getByRole('tab').nth(1).click();
      await page.locator('li[data-key] button').first().click();
      await page.getByRole('dialog').waitFor();
      await page.waitForTimeout(500);
      await expectNoViolations(page, 'setting editor');
      await page.keyboard.press('Escape');

      const { email, password } = admin();
      const adminPage = await newSession(browser, language);
      await signIn(adminPage, email, password);
      await adminPage.goto('/configuration/settings/global');
      await adminPage.locator('main h1').first().waitFor();
      await adminPage.waitForTimeout(300);
      await expectNoViolations(adminPage, 'general settings');
      await adminPage.context().close();
    });
  });
}

// Educational Foundation: the definition list, form and details screens shared by every Education and Catalog
// type, and each module's own screens, in both directions.
const educationScreens = [
  '/education',
  '/education/stages',
  '/education/stages/new',
  '/education/programs/new',
  '/education/academic-years',
  '/education/grade-subjects',
  '/education/groups',
  '/education/groups/new',
  '/education/history',
];

/** Scanned as a Head Supervisor: nobody else opens the forms, the load and the own text. */
const catalogScreens = [
  '/catalog',
  '/catalog/medical-categories',
  '/catalog/medical-categories/new',
  '/catalog/medical-diagnoses',
  '/catalog/medical-diagnoses/new',
  '/catalog/disciplines',
  '/catalog/disciplines/new',
  '/catalog/domains',
  '/catalog/skill-areas',
  '/catalog/skill-areas/new',
  '/catalog/skill-items',
  '/catalog/skill-items/new',
  '/catalog/rating-meanings',
  '/catalog/standard-set',
  '/catalog/gaps',
  '/catalog/goals',
  '/catalog/objectives',
  '/catalog/services',
  '/catalog/accommodations',
  '/catalog/tools',
  '/catalog/session-forms',
  '/catalog/session-forms/new',
  '/catalog/age-ranges',
  '/catalog/age-ranges/new',
  '/catalog/iep-templates',
  '/catalog/iep-templates/new',
  '/catalog/checklists',
  '/catalog/checklists/new',
  '/catalog/checklists/load',
  '/catalog/own-text',
  '/catalog/skills',
  '/catalog/skills/new',
  '/catalog/evaluation-scales/new',
  '/catalog/measurement-methods/new',
  '/catalog/branch-services',
];

/** One entry of each kind whose own page is scanned. Answers with the paths of those pages. */
async function detailsPages(api: ApiAs, language: string): Promise<string[]> {
  const make = async (segment: string, prefix: string, rest: object = {}) => {
    const entry = code(`${prefix}${language}`);
    const body = { code: entry, nameAr: `ع ${entry}`, nameEn: `N ${entry}`, ...rest };
    return (await api.post<{ id: string }>(`/api/v1/catalog/${segment}`, body)).id;
  };
  const first = async (segment: string) =>
    (await api.get<{ id: string }[]>(`/api/v1/catalog/${segment}/lookup`))[0].id;

  const domain = await first('domains');
  const discipline = await make('disciplines', 'AXD');
  const area = await make('skill-areas', 'AXA', { parentId: domain });
  const category = await make('medical-categories', 'AXC', {
    links: { disciplines: [discipline] },
  });
  const diagnosis = await make('medical-diagnoses', 'AXG', { parentId: category });
  const checklist = await make('checklists', 'AXL', {
    attributes: { discipline, masteryRule: { percent: 80, sessions: 3, consecutive: true } },
    items: [
      {
        section: { ar: 'الاستماع', en: 'Listening' },
        name: { ar: `بند ${language} ${run}`, en: `Item ${language} ${run}` },
        type: 'YesNo',
        skillArea: area,
      },
    ],
  });
  // Older than any student, and inactive again so that the scan in the other language can have the same ages.
  const range = await make('age-ranges', 'AXR', {
    attributes: { startMonths: 1190, endMonths: 1200 },
  });
  await api.send('post', `/api/v1/catalog/age-ranges/${range}/deactivate`, null);
  return [
    `/catalog/age-ranges/${range}`,
    `/catalog/age-ranges/${range}/edit`,
    `/catalog/domains/${domain}`,
    `/catalog/disciplines/${discipline}`,
    `/catalog/skill-areas/${area}`,
    `/catalog/medical-categories/${category}`,
    `/catalog/medical-diagnoses/${diagnosis}`,
    `/catalog/iep-templates/${await first('iep-templates')}`,
    `/catalog/checklists/${checklist}`,
  ];
}

for (const language of ['en', 'ar'] as const) {
  test.describe(`educational foundation accessibility (${language})`, () => {
    test.use({ language });

    test('Education screens have no WCAG A/AA violations', async ({ page }) => {
      test.setTimeout(120_000);
      await signIn(page, AHMED);
      for (const path of educationScreens) await scan(page, path);
    });

    test('Catalog screens have no WCAG A/AA violations', async ({ page, request }) => {
      test.setTimeout(240_000);
      const api = await asHeadSupervisor(page, request, `axe-${language}`);
      for (const path of catalogScreens) await scan(page, path);
      for (const path of await detailsPages(api, language)) await scan(page, path);
    });
  });
}

test('the sign-in page has no WCAG A/AA violations', async ({ page }) => {
  await page.goto('/auth/sign-in');
  await page.locator('#email').waitFor();
  await expectNoViolations(page, 'sign-in');
});

test.describe('accessibility on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the header has no WCAG A/AA violations, and names the user', async ({ page }) => {
    await signIn(page, AHMED);
    await scan(page, '/home');
    await expect(page.locator('header button.user')).toHaveAccessibleName(/\S/);
  });
});
