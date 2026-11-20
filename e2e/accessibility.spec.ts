import AxeBuilder from '@axe-core/playwright';
import { Page } from '@playwright/test';
import { AHMED, expect, signIn, test } from './support';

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
  '/identity/roles',
  '/identity/roles/new',
  '/identity/security-activity',
  '/me',
  '/me/sessions',
  '/me/password',
  '/organization',
  '/organization/company',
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

test('the sign-in page has no WCAG A/AA violations', async ({ page }) => {
  await page.goto('/auth/sign-in');
  await page.locator('#email').waitFor();
  await expectNoViolations(page, 'sign-in');
});
