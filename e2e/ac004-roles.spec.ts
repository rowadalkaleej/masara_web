import { AHMED, RAW, expect, run, signIn, test } from './support';

// AC-004: administrators can create roles and assign permissions.
test('Ahmed creates the Speech Therapist role and ticks its permissions', async ({ page }) => {
  const name = `Speech Therapist ${run}`;
  await signIn(page, AHMED);

  await page.goto('/identity/roles/new');
  await page.locator('#nameAr').fill(`أخصائي نطق ${run}`);
  await page.locator('#nameEn').fill(name);
  await page.locator('button[type=submit]').click();
  await expect(page).toHaveURL(/\/identity\/roles\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name })).toBeVisible();

  await page.getByRole('checkbox', { name: /^View users/ }).check();
  await page.getByRole('checkbox', { name: /^View branches/ }).check();
  await page.getByRole('button', { name: 'Save' }).click();
  // Not "Role saved.": that toast from creating the role may still be showing, and reloading before
  // the save finishes would cancel it.
  await expect(page.getByText('Permissions saved.')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('checkbox', { name: /^View users/ })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: /^View branches/ })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: /^Create users/ })).not.toBeChecked();
  // A permission has its name only.
  await expect(page.locator('app-permission-matrix')).not.toContainText('identity.users.view');

  await page.getByRole('tab', { name: 'History' }).click();
  const history = page.locator('app-audit-table');
  await expect(history).toContainText('View branches');
  await expect(history).toContainText(name);
  await expect(history).not.toContainText(RAW);

  await page.goto('/identity/roles');
  await expect(page.getByRole('row', { name: new RegExp(name) })).toBeVisible();
});
