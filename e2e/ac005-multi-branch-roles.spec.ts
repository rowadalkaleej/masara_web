import { AHMED, expect, signIn, test } from './support';

// AC-005: a user can be assigned different roles across multiple branches.
test('Sara holds Branch Manager in Riyadh and Teacher in Jeddah', async ({ page }) => {
  await signIn(page, AHMED);
  await page.goto('/identity/users?search=sara');
  await page
    .getByRole('row', { name: /Sara Al-Qahtani/ })
    .getByRole('link')
    .first()
    .click();
  await page.getByRole('tab', { name: 'Access' }).click();

  const riyadh = page.locator('.card', { hasText: 'Riyadh Branch' });
  const jeddah = page.locator('.card', { hasText: 'Jeddah Branch' });
  await expect(riyadh).toContainText('Branch Manager');
  await expect(riyadh).not.toContainText('Teacher');
  await expect(jeddah).toContainText('Teacher');
  await expect(jeddah).not.toContainText('Branch Manager');
});
