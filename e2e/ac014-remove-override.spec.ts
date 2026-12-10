import { AHMED, ApiAs, expect, settingRow, signIn, test } from './support';

const KEY = 'localization.defaultLanguage';

// AC-014: removing an override restores the inherited value.
test("restoring Jeddah's value inherits the global one", async ({ page, request }) => {
  const ahmedApi = await ApiAs.signIn(request, AHMED);
  const jeddah = await ahmedApi.branchId('JED');
  const before = (
    await ahmedApi.get<{ key: string; value: unknown }[]>('/api/v1/configuration/settings/global')
  ).find((r) => r.key === KEY)!.value;
  await ahmedApi.setSetting(`${KEY}/global`, 'ar');
  await ahmedApi.setSetting(`${KEY}/branches/${jeddah}`, 'en');

  try {
    await signIn(page, AHMED);
    await page.goto(`/configuration/settings/branches/${jeddah}`);
    const row = await settingRow(page, 'Localization', KEY);
    await row.getByRole('button', { name: 'Restore inherited' }).click();
    const confirm = page.getByRole('dialog');
    await expect(confirm).toContainText('Arabic from Global');
    await confirm.getByRole('button', { name: 'Restore inherited' }).click();
    await expect(page.getByText('Inherited value restored.')).toBeVisible();
    await expect(row).toContainText('Arabic');
    await expect(row).toContainText('Inherited');
    await expect(row.locator('app-source-badge')).toHaveText('Global');
    expect(await ahmedApi.effective(KEY, jeddah)).toBe('ar');
  } finally {
    await ahmedApi.removeSetting(`${KEY}/branches/${jeddah}`);
    await ahmedApi.setSetting(`${KEY}/global`, before);
  }
});
