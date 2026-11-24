import { AHMED, ApiAs, SARA, chooseSetting, expect, settingRow, signIn, test } from './support';

const KEY = 'localization.weekStartDay';

// AC-012: a branch administrator overrides permitted company settings for their branch only.
test('Sara customizes Riyadh, cannot change a company-only setting, and only views Jeddah', async ({
  page,
  request,
}) => {
  const ahmedApi = await ApiAs.signIn(request, AHMED);
  const riyadh = await ahmedApi.branchId('RUH');
  const jeddah = await ahmedApi.branchId('JED');
  await ahmedApi.setSetting(`${KEY}/company`, 'sunday');
  await ahmedApi.removeSetting(`${KEY}/branches/${riyadh}`);

  try {
    await signIn(page, SARA);
    await page.goto(`/configuration/settings/branches/${riyadh}`);
    await expect(page.locator('main h1')).toHaveText('Branch settings');
    const row = await settingRow(page, 'Localization', KEY);
    await expect(row).toContainText('Sunday');
    await expect(row.locator('app-source-badge')).toHaveText('Company');
    await chooseSetting(page, row, 'Customize', 'Saturday');
    await expect(row).toContainText('Saturday');
    await expect(row.locator('app-source-badge')).toHaveText('Branch');
    expect(await ahmedApi.effective(KEY, riyadh)).toBe('saturday');
    expect(await ahmedApi.effective(KEY, jeddah)).toBe('sunday');

    // Lockout is decided for the whole company.
    const lockout = await settingRow(page, 'Security', 'security.lockout.maxFailedAttempts');
    await expect(lockout).toContainText('Set at a higher level only');

    // In Jeddah Sara is a teacher: she sees the settings but cannot change them.
    await page.locator('#settings-branch').click();
    await page.getByRole('option', { name: /JED/ }).click();
    await expect(page).toHaveURL(new RegExp(jeddah));
    const jeddahRow = await settingRow(page, 'Localization', KEY);
    await expect(jeddahRow).toContainText('Sunday');
    await expect(jeddahRow).toContainText('You cannot change this here');
    await expect(jeddahRow.getByRole('button')).toHaveCount(0);
  } finally {
    await ahmedApi.removeSetting(`${KEY}/branches/${riyadh}`);
    await ahmedApi.removeSetting(`${KEY}/company`);
  }
});
