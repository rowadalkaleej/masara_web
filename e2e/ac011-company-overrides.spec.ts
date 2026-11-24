import { AHMED, ApiAs, chooseSetting, expect, settingRow, signIn, test } from './support';

const KEY = 'localization.dateFormat';

// AC-011: a company administrator overrides permitted global settings for the company.
test('Ahmed customizes the date format for the company but not a platform-only setting', async ({
  page,
  request,
}) => {
  const ahmedApi = await ApiAs.signIn(request, AHMED);
  await ahmedApi.removeSetting(`${KEY}/company`);

  try {
    await signIn(page, AHMED);
    await page.goto('/configuration/settings/company');
    const row = await settingRow(page, 'Localization', KEY);
    await expect(row).toContainText('Inherited');
    await chooseSetting(page, row, 'Customize', '2026-12-31');
    await expect(row).toContainText('2026-12-31');
    await expect(row).toContainText('Customized here');
    await expect(row.locator('app-source-badge')).toHaveText('Company');
    await expect(row.getByRole('button', { name: 'Restore inherited' })).toBeVisible();

    // Dates across the app now follow the company's format.
    await page.goto('/identity/security-activity');
    await expect(page.getByRole('row').nth(1)).toContainText(/\d{4}-\d{2}-\d{2}/);

    // The platform name is set by the platform only.
    await page.goto('/configuration/settings/company');
    const platformName = await settingRow(page, 'General', 'general.platformName');
    await expect(platformName).toContainText('Set at a higher level only');
    await expect(platformName.getByRole('button')).toHaveCount(0);
  } finally {
    await ahmedApi.removeSetting(`${KEY}/company`);
  }
});
