import { AHMED, ApiAs, chooseSetting, expect, settingRow, signIn, test } from './support';

const KEY = 'localization.calendar';

// AC-016 (settings part, BR-CFG-008): every setting change can be reviewed: who, where, when, from what to what.
test('Ahmed changes the calendar and finds the change in Settings history', async ({
  page,
  request,
}) => {
  const ahmedApi = await ApiAs.signIn(request, AHMED);
  await ahmedApi.removeSetting(`${KEY}/company`);

  try {
    await signIn(page, AHMED);
    await page.goto('/configuration/settings/company');
    const row = await settingRow(page, 'Localization', KEY);
    await chooseSetting(page, row, 'Customize', 'Hijri (Umm al-Qura)');

    await page.getByRole('link', { name: 'Settings history' }).click();
    await expect(page).toHaveURL(/\/configuration\/history\?level=company/);
    const latest = page.getByRole('row').nth(1);
    await expect(latest).toContainText('Calendar');
    await expect(latest).toContainText('Company');
    await expect(latest).toContainText(/Ahmed|ahmed@/);
    await expect(latest).toContainText(/Not set\s*→\s*Hijri \(Umm al-Qura\)/);
  } finally {
    await ahmedApi.removeSetting(`${KEY}/company`);
  }
});
