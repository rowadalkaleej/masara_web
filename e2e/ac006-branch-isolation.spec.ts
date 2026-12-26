import {
  AHMED,
  ApiAs,
  SARA,
  MOHAMED,
  expect,
  run,
  signIn,
  switchBranch,
  test,
  uniqueEmail,
} from './support';

// AC-006: users cannot access unauthorized branch information.
test('Mohamed is offered only Riyadh and Dammam', async ({ page }) => {
  await signIn(page, MOHAMED);
  await page.locator('app-branch-switcher button').click();
  await expect(page.getByRole('menuitem', { name: /Riyadh/ })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: /Dammam/ })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: /Jeddah/ })).toHaveCount(0);
});

test('Sara cannot open a Dammam-only user by typing its URL', async ({ page, request }) => {
  const ahmed = await ApiAs.signIn(request, AHMED);
  const dammamOnly = await ahmed.createUser(`Faisal ${run}`, uniqueEmail('faisal'), [
    { roleId: await ahmed.roleId('teacher'), branchId: await ahmed.branchId('DMM') },
  ]);

  await signIn(page, SARA);
  await switchBranch(page, /Riyadh Branch/);
  await page.goto(`/identity/users/${dammamOnly.id}`);

  await expect(page.getByRole('heading', { name: /not found/i })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(dammamOnly.id));
  await expect(page.getByText(`Faisal ${run}`)).toHaveCount(0);
});

test('a teacher in Jeddah is refused the Users page', async ({ page }) => {
  await signIn(page, SARA);
  await switchBranch(page, /Jeddah/);
  await page.goto('/identity/users');
  await expect(page).toHaveURL(/\/forbidden/);
});
