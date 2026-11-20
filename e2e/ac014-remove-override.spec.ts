import { AHMED, ApiAs, admin, expect, settingRow, signIn, test } from './support';

const KEY = 'localization.defaultLanguage';

// AC-014: removing an override restores the inherited value.
test("restoring Jeddah's value inherits the company's, and restoring the company's inherits global", async ({
  page,
  request,
}) => {
  const { email, password } = admin();
  const adminApi = await ApiAs.signIn(request, email, password);
  const ahmedApi = await ApiAs.signIn(request, AHMED);
  const jeddah = await ahmedApi.branchId('JED');
  const before = (
    await adminApi.get<{ key: string; value: unknown }[]>('/api/v1/configuration/settings/global')
  ).find((r) => r.key === KEY)!.value;
  await adminApi.setSetting(`${KEY}/global`, 'en');
  await ahmedApi.setSetting(`${KEY}/company`, 'ar');
  await ahmedApi.setSetting(`${KEY}/branches/${jeddah}`, 'en');

  try {
    await signIn(page, AHMED);
    await page.goto(`/configuration/settings/branches/${jeddah}`);
    const row = await settingRow(page, 'Localization', KEY);
    await row.getByRole('button', { name: 'Restore inherited' }).click();
    const confirm = page.getByRole('dialog');
    await expect(confirm).toContainText('Arabic from Company');
    await confirm.getByRole('button', { name: 'Restore inherited' }).click();
    await expect(page.getByText('Inherited value restored.')).toBeVisible();
    await expect(row).toContainText('Arabic');
    await expect(row).toContainText('Inherited');
    await expect(row.locator('app-source-badge')).toHaveText('Company');

    await page.goto('/configuration/settings/company');
    const company = await settingRow(page, 'Localization', KEY);
    await company.getByRole('button', { name: 'Restore inherited' }).click();
    await expect(page.getByRole('dialog')).toContainText('English from Global');
    await page.getByRole('dialog').getByRole('button', { name: 'Restore inherited' }).click();
    await expect(company).toContainText('English');
    await expect(company.locator('app-source-badge')).toHaveText('Global');
    expect(await ahmedApi.effective(KEY, jeddah)).toBe('en');
  } finally {
    await ahmedApi.removeSetting(`${KEY}/branches/${jeddah}`);
    await ahmedApi.removeSetting(`${KEY}/company`);
    await adminApi.setSetting(`${KEY}/global`, before);
  }
});
