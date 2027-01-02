import {
  AHMED,
  ApiAs,
  EVERY_BROWSER,
  choose,
  countTitles,
  expect,
  holdRequests,
  run,
  signIn,
  test,
  uniqueEmail,
} from './support';

test.describe('a form that saves or fails', { tag: EVERY_BROWSER }, () => {
  test('of a record that could not be read shows no fields, and can be tried again', async ({
    page,
  }) => {
    await signIn(page, AHMED);
    await page.goto('/organization/branches');
    await page.getByRole('row').nth(1).getByRole('link').first().click();
    await expect(page).toHaveURL(/\/branches\/[\w-]{36}$/);
    const id = page.url().split('/').pop()!;

    const reads = await holdRequests(page, new RegExp(`/organization/branches/${id}$`), 'GET');
    await page.goto(`/organization/branches/${id}/edit`);
    const main = page.locator('main');
    await expect(main.locator('app-skeleton')).toBeVisible();
    await expect(main.locator('form')).toHaveCount(0);
    reads.refuse();
    const again = main.getByRole('button', { name: 'Try again' });
    await expect(again).toBeVisible();
    await expect(main.locator('form')).toHaveCount(0);
    await expect(main.getByRole('heading', { level: 1 })).toHaveCount(1);

    const read = await countTitles(page);
    await again.press('Enter');
    await expect(main.locator('#code')).not.toHaveValue('');
    await expect(main.getByRole('heading', { level: 1 })).toBeFocused();
    expect(await read()).toHaveLength(1);
  });

  test('keeps the focus on "Save" with nothing to save, and says an error at once after "saved"', async ({
    page,
  }) => {
    await signIn(page, AHMED);
    await page.goto('/me');
    const name = page.locator('#fullName');
    const save = page.locator('main form').getByRole('button', { name: 'Save', exact: true });
    await expect(name).not.toHaveValue('');
    const before = await name.inputValue();
    /** What is saved stays as it was, for the other tests. */
    const type = async () => {
      await name.fill(`${before} x`);
      await name.fill(before);
      await expect(save).not.toHaveAttribute('aria-disabled', 'true');
    };
    let sent = 0;
    page.on('request', (request) => {
      if (request.method() === 'PUT') sent++;
    });
    const messages = page.locator('mat-snack-bar-container');

    await type();
    await save.press('Enter');
    await expect(messages).toContainText('Profile saved.');
    await expect(save).toBeFocused();
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await expect(save).toHaveAccessibleDescription('Nothing to save');
    await save.press('Enter');
    await name.press('Enter');
    await page.waitForTimeout(300);
    expect(sent).toBe(1);

    await type();
    await save.press('Enter');
    await expect.poll(() => sent).toBe(2);
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await type();
    await page.route(/\/identity\/me$/, (route) =>
      route.request().method() === 'PUT'
        ? route.fulfill({ status: 503, json: { code: 'test.unavailable' } })
        : route.fallback(),
    );
    await save.press('Enter');
    // Sooner than a "saved" one goes away by itself, which takes 4 seconds, and there are two of them.
    await expect(messages).toContainText('The service is unavailable', { timeout: 1500 });
    await expect(messages).toHaveCount(1);
    await expect(save).toBeFocused();
    await expect(save).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('has its message in the new language when the app changes it, read once', async ({
    page,
  }) => {
    await signIn(page, AHMED);
    await page.goto('/me');
    const name = page.locator('#fullName');
    await expect(name).not.toHaveValue('');
    const before = await name.inputValue();
    await name.fill(`${before} x`);
    await name.fill(before);
    await page.locator('main form').getByRole('button', { name: 'Save', exact: true }).click();
    const message = page.locator('mat-snack-bar-container');
    // In this element a screen reader finds it.
    const live = message.locator('[aria-live]');
    await expect(live).toContainText('Profile saved.');
    await expect(live).toHaveAttribute('aria-live', 'polite');

    // From the keyboard: on a phone the message covers the button.
    await page.locator('app-header').getByRole('button', { name: 'العربية' }).press('Enter');
    // Sooner than it goes away by itself.
    await expect(live).toContainText('تم حفظ الملف الشخصي.', { timeout: 2500 });
    await expect(message.getByRole('button')).toHaveText('إغلاق');
    await expect(message).toHaveCSS('direction', 'rtl');
    await expect(live).toHaveAttribute('aria-live', 'off');
  });

  test('of the own profile keeps the English name when only the phone or the language changes', async ({
    page,
    request,
  }) => {
    const email = uniqueEmail('two.names');
    const password = 'TwoNames#2026-pass';
    // No two people have the same one.
    const phone = `05${String(Date.now() % 100_000_000).padStart(8, '0')}`;
    const names = { ar: `هدى ${run}`, en: `Huda ${run}` };
    const ahmed = await ApiAs.signIn(request, AHMED);
    const { temporaryPassword } = await ahmed.createUser(names.ar, email, [
      { roleId: await ahmed.roleId('teacher'), branchId: await ahmed.branchId('RUH') },
    ]);
    await ApiAs.replaceTemporaryPassword(request, email, temporaryPassword, password);
    const own = await ApiAs.signIn(request, email, password);
    await own.send('put', '/api/v1/identity/me', {
      fullName: names.ar,
      fullNameEn: names.en,
      phoneNumber: null,
      preferredLanguage: 'en',
    });

    await signIn(page, email, password);
    // On a phone the bar has no room for it.
    const name = page.locator('app-header .user-name');
    await expect(name).toHaveText(names.en);
    const form = page.locator('main form');
    const save = async (saved: string) => {
      const answer = page.waitForResponse(
        (r) => r.url().endsWith('/identity/me') && r.request().method() === 'PUT',
      );
      await form.getByRole('button', { name: saved, exact: true }).click();
      expect((await answer).ok()).toBe(true);
    };

    await page.goto('/me');
    await expect(page.locator('#fullNameEn')).toHaveValue(names.en);
    await page.locator('#phoneNumber').fill(phone);
    await save('Save');
    await page.reload();
    await expect(page.locator('#phoneNumber')).toHaveValue(phone);
    await expect(page.locator('#fullNameEn')).toHaveValue(names.en);
    await expect(name).toHaveText(names.en);

    await choose(page.locator('#preferredLanguage'), 'العربية');
    await save('Save');
    await expect(name).toHaveText(names.ar);
    await expect(page.locator('#fullNameEn')).toHaveValue(names.en);
    expect(await own.get<object>('/api/v1/identity/me')).toMatchObject({
      fullName: names.ar,
      fullNameEn: names.en,
      preferredLanguage: 'ar',
    });
  });
});
