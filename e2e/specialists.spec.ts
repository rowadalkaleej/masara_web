import {
  AHMED,
  ApiAs,
  expect,
  expectNoViolations,
  openedDialog,
  run,
  searchIn,
  signIn,
  switchBranch,
  test,
  uniqueEmail,
} from './support';

test('a specialist without a specialization is given one, and it can be taken away again', async ({
  page,
  request,
}) => {
  const api = await ApiAs.signIn(request, AHMED);
  const name = `Specialist ${run}`;
  await api.createUser(name, uniqueEmail('specialist'), [
    { roleId: await api.roleId('specialist'), branchId: await api.branchId('RUH') },
  ]);
  const [held] = await api.get<{ nameEn: string }[]>('/api/v1/catalog/specializations/lookup');

  await signIn(page, AHMED);
  await switchBranch(page, /Riyadh Branch/);
  await page.goto('/education');
  await page.getByRole('link', { name: 'Specialists' }).first().click();
  await expect(page).toHaveURL(/\/education\/specialists$/);
  await page.getByRole('textbox', { name: 'Search' }).fill(name);
  const row = page.getByRole('row', { name: new RegExp(name) });
  await expect(row).toContainText('No specialization recorded');
  await expectNoViolations(page, 'specialists list');

  await row.getByRole('button', { name: `Edit the specializations of ${name}` }).click();
  const dialog = await openedDialog(page);
  await expect(dialog).toContainText(name);
  await expectNoViolations(page, 'specializations form', 'app-specialist-dialog');
  await searchIn(dialog.locator('#specialist-specializations'), held.nameEn);
  await page.getByRole('option').filter({ hasText: held.nameEn }).first().click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Specializations saved.')).toBeVisible();
  await expect(row).toContainText(held.nameEn);
  await expect(row).not.toContainText('No specialization recorded');

  await row.getByRole('button', { name: `Edit the specializations of ${name}` }).click();
  await dialog.getByRole('button', { name: 'Remove' }).click();
  await dialog.getByRole('heading').click(); // The search has the focus now, and its list covers the button.
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(row).toContainText('No specialization recorded');
});

for (const language of ['en', 'ar'] as const) {
  test.describe(`specialists screen (${language})`, () => {
    test.use({ language });

    test('has no WCAG A/AA violations', async ({ page }) => {
      await signIn(page, AHMED);
      await page.goto('/education/specialists');
      await page.locator('main h1').first().waitFor();
      await expectNoViolations(page, '/education/specialists');
    });
  });
}
