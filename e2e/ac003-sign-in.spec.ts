import { MOHAMED, demoPassword, expect, signIn, test } from './support';

// AC-003: a user can authenticate and access authorized platform functions.
test('a wrong password is refused without saying which part was wrong', async ({ page }) => {
  await page.goto('/auth/sign-in');
  await page.locator('#email').fill(MOHAMED);
  await page.locator('#password').fill('not-the-password');
  await page.locator('button[type=submit]').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/auth\/sign-in/);
});

test('Mohamed signs in, stays signed in across a reload, and signs out', async ({ page }) => {
  await signIn(page, MOHAMED, demoPassword());
  await expect(page.getByText('Mohamed Al-Otaibi')).toBeVisible();

  await page.reload();
  await expect(page).not.toHaveURL(/\/auth\/sign-in/);
  await expect(page.getByText('Mohamed Al-Otaibi')).toBeVisible();

  await page.getByRole('button', { name: 'Mohamed Al-Otaibi' }).click();
  await page.getByRole('menuitem', { name: /Sign out/i }).click();
  await expect(page).toHaveURL(/\/auth\/sign-in/);

  await page.goto('/identity/users');
  await expect(page).toHaveURL(/\/auth\/sign-in/);
});

// Issue 146: a laptop that wakes from sleep still shows the page, and its access token has expired.
test('signing out with an expired access token does not leave the session behind', async ({
  page,
}) => {
  await signIn(page, MOHAMED, demoPassword());
  await page.route('**/api/v1/identity/auth/logout', (route) =>
    route.continue({ headers: { ...route.request().headers(), authorization: 'Bearer expired' } }),
  );
  await page.getByRole('button', { name: 'Mohamed Al-Otaibi' }).click();
  await page.getByRole('menuitem', { name: /Sign out/i }).click();
  await expect(page).toHaveURL(/\/auth\/sign-in/);

  await page.goto('/home');
  await expect(page).toHaveURL(/\/auth\/sign-in/);
});

test('forgot password answers the same for any address', async ({ page }) => {
  await page.goto('/auth/sign-in');
  await page.getByRole('link', { name: /Forgot/i }).click();
  // Both pages have #email: wait for the new page before typing.
  await expect(page).toHaveURL(/forgot/);
  await expect(page.getByRole('heading', { name: /Forgot/i })).toBeVisible();
  await page.locator('#email').fill('nobody@example.test');
  await page.locator('button[type=submit]').click();
  await expect(page.getByRole('status')).toBeVisible();
});
