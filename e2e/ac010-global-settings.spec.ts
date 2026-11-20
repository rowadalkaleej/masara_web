import {
  AHMED,
  ApiAs,
  admin,
  chooseSetting,
  expect,
  newSession,
  settingRow,
  signIn,
  test,
} from './support';

const KEY = 'localization.weekStartDay';

// AC-010: global settings are platform-wide defaults that every company and branch inherits.
test('the platform administrator sets a global value that the company inherits', async ({
  page,
  browser,
  request,
}) => {
  const { email, password } = admin();
  const adminApi = await ApiAs.signIn(request, email, password);
  const ahmedApi = await ApiAs.signIn(request, AHMED);
  const riyadh = await ahmedApi.branchId('RUH');
  await ahmedApi.removeSetting(`${KEY}/company`);
  await ahmedApi.removeSetting(`${KEY}/branches/${riyadh}`);
  const before = (
    await adminApi.get<{ key: string; value: unknown }[]>('/api/v1/configuration/settings/global')
  ).find((r) => r.key === KEY)!.value;

  try {
    await signIn(page, email, password);
    await page.goto('/configuration/settings/global');
    await expect(page.locator('main h1')).toHaveText('General settings');
    const row = await settingRow(page, 'Localization', KEY);
    await chooseSetting(page, row, 'Edit', 'Monday');
    await expect(row).toContainText('Monday');
    await expect(row.locator('app-source-badge')).toHaveText('Global');

    // Ahmed's company has no value of its own: it shows the global one, and so does every branch.
    const ahmed = await newSession(browser);
    await signIn(ahmed, AHMED);
    await ahmed.goto('/configuration/settings/company');
    const companyRow = await settingRow(ahmed, 'Localization', KEY);
    await expect(companyRow).toContainText('Monday');
    await expect(companyRow.locator('app-source-badge')).toHaveText('Global');
    await expect(companyRow).toContainText('Inherited');
    expect(await ahmedApi.effective(KEY, riyadh)).toBe('monday');

    // Global values are the platform administrator's alone.
    await ahmed.goto('/configuration/settings/global');
    await expect(ahmed.locator('main h1')).toHaveText('Access denied');
    await ahmed.context().close();
  } finally {
    await adminApi.setSetting(`${KEY}/global`, before);
  }
});
