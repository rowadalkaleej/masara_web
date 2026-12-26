import { AHMED, ApiAs, expect, newSession, run, signIn, test, uniqueEmail } from './support';

// AC-008: administrators can activate and deactivate user accounts.
test('a deactivated user is signed out and refused, then restored', async ({
  page,
  browser,
  request,
}) => {
  const ahmedApi = await ApiAs.signIn(request, AHMED);
  const email = uniqueEmail('omar');
  const omar = await ahmedApi.createUser(`Omar ${run}`, email, [
    { roleId: await ahmedApi.roleId('specialist'), branchId: await ahmedApi.branchId('RUH') },
  ]);

  const omarPage = await newSession(browser);
  await signIn(omarPage, email, omar.temporaryPassword);
  await expect(omarPage).toHaveURL(/\/me\/password/);

  await signIn(page, AHMED);
  await page.goto(`/identity/users/${omar.id}`);
  await page.getByRole('button', { name: 'Deactivate' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('User deactivated.')).toBeVisible();

  await omarPage.reload();
  await expect(omarPage).toHaveURL(/\/auth\/sign-in/);
  await omarPage.locator('#email').fill(email);
  await omarPage.locator('#password').fill(omar.temporaryPassword);
  await omarPage.locator('button[type=submit]').click();
  await expect(omarPage.getByRole('alert')).toContainText(/deactivated/i);

  await page.getByRole('button', { name: 'Activate' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Activate' }).click();
  await expect(page.getByText('User activated.')).toBeVisible();

  await signIn(omarPage, email, omar.temporaryPassword);
  await expect(omarPage).toHaveURL(/\/me\/password/);
  await omarPage.context().close();
});
