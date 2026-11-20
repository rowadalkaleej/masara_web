import { AHMED, SARA, expect, run, signIn, test } from './support';

// AC-001: administrators can create, edit and list branches; a code is unique and never changes.
test('Ahmed creates, edits and finds a branch; Sara cannot create one', async ({
  page,
  browser,
}) => {
  const code = `M${run}`.toUpperCase().slice(0, 20);
  await signIn(page, AHMED);

  await page.goto('/organization/branches');
  await page.getByRole('link', { name: 'New branch' }).click();
  await page.locator('#code').fill(code.toLowerCase());
  await expect(page.locator('#code')).toHaveValue(code);
  await page.locator('#city').fill('Makkah');
  await page.locator('#nameAr').fill(`فرع مكة ${run}`);
  await page.locator('#nameEn').fill(`Makkah ${run}`);
  await page.getByRole('button', { name: 'Save' }).click();

  // The new branch opens on its details page.
  await expect(page.locator('main h1')).toHaveText(`Makkah ${run}`);
  await page.getByRole('link', { name: 'Edit' }).click();
  await expect(page.locator('#code')).toBeDisabled();
  await page.locator('#nameEn').fill(`Makkah Al-Mukarramah ${run}`);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('main h1')).toHaveText(`Makkah Al-Mukarramah ${run}`);

  // The same code again is refused on the code field.
  await page.goto('/organization/branches/new');
  await page.locator('#code').fill(code);
  await page.locator('#city').fill('Makkah');
  await page.locator('#nameAr').fill('مكرر');
  await page.locator('#nameEn').fill('Duplicate');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Another branch already uses this code.')).toBeVisible();

  // The list finds it by its new name.
  await page.goto('/organization/branches');
  await page.getByPlaceholder('Search by code or name').fill('Mukarramah');
  await expect(page.getByRole('link', { name: code })).toBeVisible();

  // Sara manages one branch: no create button, and the create page is closed to her.
  const sara = await browser.newPage();
  await signIn(sara, SARA);
  await sara.goto('/organization/branches');
  await expect(sara.locator('main h1')).toBeVisible();
  await expect(sara.getByRole('link', { name: 'New branch' })).toHaveCount(0);
  await sara.goto('/organization/branches/new');
  await expect(sara).not.toHaveURL(/\/branches\/new$/);
  await sara.close();
});
