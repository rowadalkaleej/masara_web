import {
  AHMED,
  ApiAs,
  SARA,
  choose,
  chooseSetting,
  expect,
  newSession,
  settingRow,
  signIn,
  test,
} from './support';

const KEY = 'localization.weekStartDay';

/** The stored global value of `key`, to put back after a test. */
async function globalValue(api: ApiAs, key: string): Promise<unknown> {
  return (
    await api.get<{ key: string; value: unknown }[]>('/api/v1/configuration/settings/global')
  ).find((r) => r.key === key)!.value;
}

// AC-010: global settings are the organization's values, which every branch inherits.
test('the organization administrator sets a global value that every branch inherits', async ({
  page,
  browser,
  request,
}) => {
  const ahmedApi = await ApiAs.signIn(request, AHMED);
  const riyadh = await ahmedApi.branchId('RUH');
  await ahmedApi.removeSetting(`${KEY}/branches/${riyadh}`);
  const before = await globalValue(ahmedApi, KEY);

  try {
    await signIn(page, AHMED);
    await page.goto('/configuration/settings/global');
    await expect(page.locator('main h1')).toHaveText('General settings');
    const row = await settingRow(page, 'Localization', KEY);
    await chooseSetting(page, row, 'Edit', 'Monday');
    await expect(row).toContainText('Monday');
    await expect(row.locator('app-source-badge')).toHaveText('Global');

    // Riyadh has no value of its own: it shows the global one.
    await page.goto(`/configuration/settings/branches/${riyadh}`);
    const branchRow = await settingRow(page, 'Localization', KEY);
    await expect(branchRow).toContainText('Monday');
    await expect(branchRow.locator('app-source-badge')).toHaveText('Global');
    await expect(branchRow).toContainText('Inherited');
    expect(await ahmedApi.effective(KEY, riyadh)).toBe('monday');

    // Global values need organization-wide access: Sara manages one branch only.
    const sara = await newSession(browser);
    await signIn(sara, SARA);
    await sara.goto('/configuration/settings/global');
    await expect(sara.getByText('Global settings need organization-wide access')).toBeVisible();
    await sara.context().close();
  } finally {
    await ahmedApi.setSetting(`${KEY}/global`, before);
  }
});

test('Escape and a click outside do not close the dialog while it saves, and the page shows what was saved', async ({
  page,
  request,
}) => {
  const ahmedApi = await ApiAs.signIn(request, AHMED);
  const before = await globalValue(ahmedApi, KEY);
  let letGo!: () => void;
  const held = new Promise<void>((resolve) => (letGo = resolve));

  try {
    await ahmedApi.setSetting(`${KEY}/global`, 'sunday');
    await signIn(page, AHMED);
    await page.goto('/configuration/settings/global');
    const row = await settingRow(page, 'Localization', KEY);
    await expect(row).toContainText('Sunday');
    await row.getByRole('button', { name: 'Edit' }).click();
    const dialog = page.getByRole('dialog');
    await choose(dialog.locator('#setting-value'), 'Monday', { exact: true });
    await page.route(/\/configuration\/settings\//, async (route) => {
      if (route.request().method() === 'PUT') await held;
      await route.fallback();
    });
    const save = dialog.getByRole('button', { name: 'Save' });
    await save.click();
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Escape');
    await page.mouse.click(5, 5);
    // Longer than a dialog takes to close.
    await page.waitForTimeout(500);
    await expect(dialog).toBeVisible();

    letGo();
    await expect(dialog).toHaveCount(0);
    await expect(row).toContainText('Monday');
  } finally {
    letGo();
    await ahmedApi.setSetting(`${KEY}/global`, before);
  }
});

const DATE_FORMAT = 'localization.dateFormat';

// AC-011 (one organization): a global value applies across the app at once.
test('Ahmed changes the date format for the whole organization', async ({ page, request }) => {
  const ahmedApi = await ApiAs.signIn(request, AHMED);
  const before = await globalValue(ahmedApi, DATE_FORMAT);

  try {
    await signIn(page, AHMED);
    await page.goto('/configuration/settings/global');
    const row = await settingRow(page, 'Localization', DATE_FORMAT);
    await chooseSetting(page, row, 'Edit', '2026-12-31');
    await expect(row).toContainText('2026-12-31');
    await expect(row.locator('app-source-badge')).toHaveText('Global');

    // Dates across the app now follow the new format.
    await page.goto('/identity/security-activity');
    await expect(page.getByRole('row').nth(1)).toContainText(/\d{4}-\d{2}-\d{2}/);
  } finally {
    await ahmedApi.setSetting(`${DATE_FORMAT}/global`, before);
  }
});
