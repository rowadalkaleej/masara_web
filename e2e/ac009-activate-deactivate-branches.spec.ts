import { AHMED, ApiAs, expect, newSession, run, signIn, test } from './support';

// AC-009: administrators can activate and deactivate branches; deactivation deletes nothing.
test('a deactivated branch signs out its only users, and reactivation restores them', async ({
  page,
  browser,
  request,
}) => {
  const ahmedApi = await ApiAs.signIn(request, AHMED);
  const code = `T${run}`.toUpperCase().slice(0, 20);
  const branch = await ahmedApi.post<{ id: string }>('/api/v1/organization/branches', {
    code,
    nameAr: `فرع الطائف ${run}`,
    nameEn: `Taif ${run}`,
    city: 'Taif',
  });
  const email = `layla.${run}@demo.masara.local`;
  const password = 'Layla#2026-pass';
  const layla = await ahmedApi.createUser(`Layla ${run}`, email, [
    { roleId: await ahmedApi.roleId('teacher'), branchId: branch.id },
  ]);
  const laylaApi = await ApiAs.signIn(request, email, layla.temporaryPassword);
  await laylaApi.send('post', '/api/v1/identity/auth/change-password', {
    currentPassword: layla.temporaryPassword,
    newPassword: password,
  });

  const laylaPage = await newSession(browser);
  await signIn(laylaPage, email, password);

  await signIn(page, AHMED);
  await page.goto(`/organization/branches/${branch.id}`);
  await page.getByRole('button', { name: 'Deactivate branch' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate branch' }).click();
  await expect(page.getByText('Branch deactivated.')).toBeVisible();
  await expect(page.getByText('Inactive', { exact: true }).first()).toBeVisible();

  // Layla had only this branch: she is signed out, and after signing in she is told why.
  await laylaPage.reload();
  await expect(laylaPage).toHaveURL(/\/auth\/sign-in/);
  await signIn(laylaPage, email, password);
  await expect(laylaPage.getByText('No branch available')).toBeVisible();

  // Nothing was deleted: she is still listed under the branch.
  await page.getByRole('tab', { name: 'Users' }).click();
  await expect(page.getByRole('link', { name: `Layla ${run}` })).toBeVisible();

  await page.getByRole('button', { name: 'Activate branch' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Activate branch' }).click();
  await expect(page.getByText('Branch activated.')).toBeVisible();

  await laylaPage.getByRole('button', { name: 'Check again' }).click();
  await expect(laylaPage).not.toHaveURL(/no-branch/);
  await expect(laylaPage.getByText('No branch available')).toHaveCount(0);
  await laylaPage.context().close();
});
