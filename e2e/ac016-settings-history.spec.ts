import { AHMED, ApiAs, chooseSetting, expect, settingRow, signIn, test } from './support';

const KEY = 'localization.calendar';

// AC-016 (settings part, BR-CFG-008): every setting change can be reviewed: who, where, when, from what to what.
test('Ahmed changes the calendar and finds the change in Settings history', async ({
  page,
  request,
}) => {
  const ahmedApi = await ApiAs.signIn(request, AHMED);
  const before = (
    await ahmedApi.get<{ key: string; value: unknown }[]>('/api/v1/configuration/settings/global')
  ).find((r) => r.key === KEY)!.value;
  await ahmedApi.setSetting(`${KEY}/global`, 'gregorian');

  try {
    await signIn(page, AHMED);
    await page.goto('/configuration/settings/global');
    const row = await settingRow(page, 'Localization', KEY);
    await chooseSetting(page, row, 'Edit', 'Hijri (Umm al-Qura)');

    await page.getByRole('link', { name: 'Settings history' }).click();
    await expect(page).toHaveURL(/\/configuration\/history\?level=global/);
    const latest = page.getByRole('row').nth(1);
    await expect(latest).toContainText('Calendar');
    await expect(latest).toContainText('Global');
    await expect(latest).toContainText(/Ahmed|ahmed@/);
    await expect(latest).toContainText(/Gregorian\s*→\s*Hijri \(Umm al-Qura\)/);
  } finally {
    await ahmedApi.setSetting(`${KEY}/global`, before);
  }
});
