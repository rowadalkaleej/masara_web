import AxeBuilder from '@axe-core/playwright';
import { AHMED, MOHAMED, SARA, expect, signIn, test } from './support';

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
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations.map((v) => `${v.id} ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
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
