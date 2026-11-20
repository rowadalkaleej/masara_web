import { AHMED, ApiAs, admin, expect, settingRow, signIn, test } from './support';

const KEY = 'localization.defaultLanguage';

// AC-013: the effective value follows the BRD example. Global English, company Arabic, Riyadh inherits
// Arabic, Jeddah overrides with English.
test('each branch shows its effective value and where it comes from', async ({ page, request }) => {
  const { email, password } = admin();
  const adminApi = await ApiAs.signIn(request, email, password);
  const ahmedApi = await ApiAs.signIn(request, AHMED);
  const riyadh = await ahmedApi.branchId('RUH');
  const jeddah = await ahmedApi.branchId('JED');
  const before = (
    await adminApi.get<{ key: string; value: unknown }[]>('/api/v1/configuration/settings/global')
  ).find((r) => r.key === KEY)!.value;

  await adminApi.setSetting(`${KEY}/global`, 'en');
  await ahmedApi.setSetting(`${KEY}/company`, 'ar');
  await ahmedApi.removeSetting(`${KEY}/branches/${riyadh}`);
  await ahmedApi.setSetting(`${KEY}/branches/${jeddah}`, 'en');

  try {
    await signIn(page, AHMED);
    await page.goto('/configuration/settings/company');
    const company = await settingRow(page, 'Localization', KEY);
    await expect(company).toContainText('Arabic');
    await expect(company.locator('app-source-badge')).toHaveText('Company');

    await page.goto(`/configuration/settings/branches/${riyadh}`);
    const riyadhRow = await settingRow(page, 'Localization', KEY);
    await expect(riyadhRow).toContainText('Arabic');
    await expect(riyadhRow.locator('app-source-badge')).toHaveText('Company');
    await expect(riyadhRow).toContainText('Inherited');

    await page.goto(`/configuration/settings/branches/${jeddah}`);
    const jeddahRow = await settingRow(page, 'Localization', KEY);
    await expect(jeddahRow).toContainText('English');
    await expect(jeddahRow.locator('app-source-badge')).toHaveText('Branch');
    await expect(jeddahRow).toContainText('Customized here');

    expect(await ahmedApi.effective(KEY, riyadh)).toBe('ar');
    expect(await ahmedApi.effective(KEY, jeddah)).toBe('en');
  } finally {
    await ahmedApi.removeSetting(`${KEY}/branches/${jeddah}`);
    await ahmedApi.removeSetting(`${KEY}/company`);
    await adminApi.setSetting(`${KEY}/global`, before);
  }
});
