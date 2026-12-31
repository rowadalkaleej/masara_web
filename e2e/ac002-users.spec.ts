import { AHMED, choose, expect, run, signIn, test, uniqueEmail } from './support';

// AC-002: an authorized administrator can create and manage user accounts.
test('Ahmed creates a user, finds them, and edits their profile', async ({ page }) => {
  const email = uniqueEmail('noura');
  await signIn(page, AHMED);

  await page.goto('/identity/users/new');
  await page.locator('#fullName').fill(`Noura ${run}`);
  await page.locator('#email').fill(email);
  await page.getByRole('button', { name: 'Add role' }).click();
  await choose(page.locator('app-list-select[formcontrolname=roleId] mat-select'), /Teacher/);
  await choose(page.locator('app-list-select[formcontrolname=branchId] mat-select'), /Riyadh/);
  await page.getByRole('button', { name: 'New user' }).click();
  await expect(page.getByText(`An invitation was sent to ${email}.`)).toBeVisible();

  await page.goto('/identity/users');
  await page.getByRole('textbox', { name: 'Search' }).fill(`Noura ${run}`);
  const row = page.getByRole('row', { name: new RegExp(email) });
  await expect(row).toBeVisible();
  await expect(row).toContainText('Teacher');
  await row.getByRole('link').first().click();

  await expect(page.getByRole('heading', { name: `Noura ${run}` })).toBeVisible();
  // A new number each run: phone numbers are unique, and the suite may run again on the same database.
  const phone = `05${String(Date.now()).slice(-8)}`;
  await page.locator('#phoneNumber').fill(phone);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('User saved.')).toBeVisible();

  await page.reload();
  await expect(page.locator('#phoneNumber')).toHaveValue(phone);
});

// The rows stand in the form only. With the keyboard nobody loses their place among them.
test('the focus stays among the first roles of a new user when one is removed with the keyboard', async ({
  page,
}) => {
  await signIn(page, AHMED);
  await page.goto('/identity/users/new');
  const add = page.getByRole('button', { name: 'Add role' });
  const remove = page.getByRole('button', { name: 'Remove role' });
  await add.click();
  await add.click();
  await expect(remove).toHaveCount(2);

  await remove.first().focus();
  await page.keyboard.press('Enter');
  await expect(remove).toHaveCount(1);
  await expect(remove).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(remove).toHaveCount(0);
  await expect(add).toBeFocused();
});
