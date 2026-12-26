import { SARA, expect, signIn, switchBranch, test } from './support';

// AC-007: a user assigned to multiple branches can switch between authorized branches.
test('Sara switches Riyadh to Jeddah and the menu follows her roles', async ({ page }) => {
  await signIn(page, SARA);
  const nav = page.locator('app-sidebar');

  await switchBranch(page, /Riyadh Branch/);
  await expect(nav.getByRole('link', { name: 'Users' })).toBeVisible();

  await switchBranch(page, /Jeddah/);
  await expect(nav.getByRole('link', { name: 'Users' })).toHaveCount(0);

  await page.reload();
  await expect(page.locator('app-branch-switcher button')).toContainText(/Jeddah/);
  await expect(nav.getByRole('link', { name: 'Users' })).toHaveCount(0);

  await switchBranch(page, /Riyadh Branch/);
  await expect(nav.getByRole('link', { name: 'Users' })).toBeVisible();
});

test.describe('in Arabic', () => {
  test.use({ language: 'ar' });

  test('the switcher and menu work right to left', async ({ page }) => {
    await signIn(page, SARA);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await switchBranch(page, /الرياض/);
    await expect(
      page.locator('app-sidebar').getByRole('link', { name: 'المستخدمون' }),
    ).toBeVisible();
    await switchBranch(page, /جدة/);
    await expect(page.locator('app-sidebar').getByRole('link', { name: 'المستخدمون' })).toHaveCount(
      0,
    );
  });
});
