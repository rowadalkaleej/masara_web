import { AHMED, ApiAs, MOHAMED, demoPassword, expect, settingRow, signIn, test } from './support';

// AC-015: unauthorized users cannot change settings.
test('Mohamed views Riyadh settings without changing them, and is refused everywhere else', async ({
  page,
  request,
}) => {
  const ahmedApi = await ApiAs.signIn(request, AHMED);
  const riyadh = await ahmedApi.branchId('RUH');
  const jeddah = await ahmedApi.branchId('JED');

  await signIn(page, MOHAMED);
  await page.goto(`/configuration/settings/branches/${riyadh}`);
  const row = await settingRow(page, 'Localization', 'localization.timeZone');
  await expect(row).toContainText('You cannot change this here');
  await expect(page.locator('li[data-key] button')).toHaveCount(0);

  // A branch that is not his, the global settings, and the history are closed to him.
  await page.goto(`/configuration/settings/branches/${jeddah}`);
  await expect(page.getByText('This branch was not found')).toBeVisible();
  await page.goto('/configuration/settings/global');
  await expect(page.getByText('Global settings need organization-wide access')).toBeVisible();
  await page.goto('/configuration/history');
  await expect(page.locator('main h1')).toHaveText('Access denied');

  // The API refuses the change even when the screen is bypassed.
  const signedIn = await request.post('/api/v1/identity/auth/login', {
    data: { email: MOHAMED, password: demoPassword() },
  });
  const { accessToken } = (await signedIn.json()) as { accessToken: string };
  const response = await request.put(
    `/api/v1/configuration/settings/localization.timeZone/branches/${riyadh}`,
    { headers: { Authorization: `Bearer ${accessToken}` }, data: { value: 'Asia/Dubai' } },
  );
  expect(response.status()).toBe(403);
});
