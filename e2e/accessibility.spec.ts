import AxeBuilder from '@axe-core/playwright';
import { Page } from '@playwright/test';
import { AHMED, ApiAs, admin, expect, newSession, signIn, test } from './support';

async function expectNoViolations(page: Page, where: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const found = results.violations.map(
    (v) => `${where}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(' ')}`,
  );
  expect(found, found.join('\n')).toEqual([]);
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
      for (const path of screens) {
        await page.goto(path);
        await page.locator('main h1').first().waitFor();
        await expectNoViolations(page, path);
      }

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
        await page.goto(path);
        await page.locator('main h1').first().waitFor();
        await page.waitForTimeout(300);
        await expectNoViolations(page, path);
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
const foundationScreens = [
  '/education',
  '/education/stages',
  '/education/stages/new',
  '/education/programs/new',
  '/education/academic-years',
  '/education/grade-subjects',
  '/education/groups',
  '/education/groups/new',
  '/education/history',
  '/catalog',
  '/catalog/domains',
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
  '/catalog/iep-templates',
  '/catalog/checklists',
  '/catalog/checklists/new',
  '/catalog/checklists/load',
  '/catalog/skills',
  '/catalog/skills/new',
  '/catalog/evaluation-scales/new',
  '/catalog/measurement-methods/new',
  '/catalog/branch-services',
];

for (const language of ['en', 'ar'] as const) {
  test.describe(`educational foundation accessibility (${language})`, () => {
    test.use({ language });

    test('Education and Catalog screens have no WCAG A/AA violations', async ({ page }) => {
      test.setTimeout(180_000);
      await signIn(page, AHMED);
      for (const path of foundationScreens) {
        await page.goto(path);
        await page.locator('main h1').first().waitFor();
        await page.waitForTimeout(300);
        await expectNoViolations(page, path);
      }

      await page.goto('/catalog/domains');
      await page.getByRole('row').nth(1).getByRole('link').first().click();
      await expect(page.locator('main h1')).toBeVisible();
      await page.waitForTimeout(300);
      await expectNoViolations(page, 'domain details');
    });
  });
}

test('the sign-in page has no WCAG A/AA violations', async ({ page }) => {
  await page.goto('/auth/sign-in');
  await page.locator('#email').waitFor();
  await expectNoViolations(page, 'sign-in');
});
