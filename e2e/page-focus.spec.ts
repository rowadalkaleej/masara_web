import { Locator, Page } from '@playwright/test';
import { AHMED, asHeadSupervisor, choose, code, expect, settingRow, signIn, test } from './support';

const title = (page: Page, name?: string | RegExp): Locator =>
  page.locator('main').getByRole('heading', { level: 1, name });

/** The outline that shows where the keyboard is. */
const outline = (element: Locator): Promise<string> =>
  element.evaluate((e) => getComputedStyle(e).outlineStyle);

/** Each time that a title gets the focus, a screen reader reads it. */
async function countTitles(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const read: string[] = [];
    Object.assign(window, { titlesRead: read });
    document.addEventListener('focusin', ({ target }) => {
      if (target instanceof HTMLHeadingElement) read.push(target.textContent.trim());
    });
  });
  return () =>
    page.evaluate(() => (window as unknown as { titlesRead: string[] }).titlesRead.splice(0));
}

/** A page that loads something shows so from the start. */
const settled = (page: Page) =>
  expect(page.locator('main :is(mat-progress-bar, app-skeleton)')).toHaveCount(0);

test.describe('the title of a page that opens gets the focus', () => {
  test('from the menu, from a link of the page and with "Back", and is read once', async ({
    page,
  }) => {
    await signIn(page, AHMED);
    const read = await countTitles(page);
    const menu = page.locator('app-sidebar');

    await menu.getByRole('link', { name: 'Users', exact: true }).click();
    await expect(title(page, 'Users')).toBeFocused();
    await settled(page);
    expect(await read()).toEqual(['Users']);
    // A mouse needs no outline.
    expect(await outline(title(page))).toBe('none');

    // Tab goes on from the title.
    await page.keyboard.press('Tab');
    await expect(page.locator('main a:focus, main button:focus')).toHaveCount(1);

    const person = page.getByRole('row').nth(1).getByRole('link').first();
    await person.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/identity\/users\/[\w-]{36}/);
    await settled(page);
    await expect(title(page)).toBeFocused();
    expect(await outline(title(page))).not.toBe('none');
    expect(await read()).toEqual([(await title(page).innerText()).trim()]);

    await page.goBack();
    await expect(title(page, 'Users')).toBeFocused();
    await settled(page);
    expect(await read()).toEqual(['Users']);
  });

  test('from the menu of the user, which has the focus until it closes', async ({ page }) => {
    await signIn(page, AHMED);
    await page.locator('app-header button.user').focus();
    await page.keyboard.press('Enter');
    await page.getByRole('menuitem', { name: 'My profile' }).press('Enter');
    await expect(page).toHaveURL(/\/me$/);
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(title(page)).toBeFocused();
  });

  test('but not with a filter or a tab', async ({ page }) => {
    await signIn(page, AHMED);
    await page.goto('/identity/users');
    const search = page.locator('main input').first();
    await search.click();
    await search.pressSequentially('sara');
    await expect(page).toHaveURL(/search=sara/);
    await settled(page);
    await expect(search).toBeFocused();

    await page.getByRole('row').nth(1).getByRole('link').first().click();
    await expect(title(page)).toBeFocused();
    await page.getByRole('tab').nth(1).click();
    await settled(page);
    await expect(page.getByRole('tab').nth(1)).toBeFocused();
  });

  test('after a deletion on the page of the entry, not the button that is gone', async ({
    page,
    request,
  }) => {
    const head = await asHeadSupervisor(page, request, 'page-focus');
    const entry = code('PGF');
    // Far above the age of any student.
    const { id } = await head.post<{ id: string }>('/api/v1/catalog/age-ranges', {
      ...{ code: entry, nameAr: `ع ${entry}`, nameEn: `N ${entry}` },
      attributes: { startMonths: 1160, endMonths: 1170 },
    });
    await page.goto(`/catalog/age-ranges/${id}`);
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('dialog').getByRole('button').last().click();
    await expect(page).toHaveURL(/\/catalog\/age-ranges$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await settled(page);
    await expect(title(page)).toBeFocused();
  });

  test('at the top of the page, also from the end of a long one, where "Back" leads', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 400 });
    await signIn(page, AHMED);
    await page.goto('/identity/users');
    await page.getByRole('row').nth(5).waitFor();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    await page.getByRole('row').last().getByRole('link').first().click();
    await expect(page).toHaveURL(/\/identity\/users\/[\w-]{36}/);
    await settled(page);
    await expect(title(page)).toBeFocused();
    await expect(title(page)).toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await page.goBack();
    await expect(title(page, 'Users')).toBeFocused();
    await expect(page.getByRole('row').last()).toBeInViewport();
  });

  test('on the pages before signing in, and on the first page after it', async ({ page }) => {
    await page.goto('/auth/sign-in');
    await page.locator('a.forgot').click();
    await expect(page).toHaveURL(/forgot-password/);
    await expect(title(page)).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL(/sign-in/);
    await expect(title(page)).toBeFocused();
    await signIn(page, AHMED);
    await expect(title(page)).toBeFocused();
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('the menu closes, and the title of the page gets the focus', async ({ page }) => {
    await signIn(page, AHMED);
    await page.locator('#nav-toggle').click();
    const users = page.locator('app-sidebar').getByRole('link', { name: 'Users', exact: true });
    await users.press('Enter');
    await expect(users).toBeHidden();
    await expect(title(page, 'Users')).toBeFocused();
  });
});

test.describe('a button that waits keeps the focus when its request fails', () => {
  /** Holds each request until it is let go, and then refuses it. */
  async function failing(page: Page, url: RegExp, method: string) {
    let sent = 0;
    let letGo!: () => void;
    const held = new Promise<void>((resolve) => (letGo = resolve));
    await page.route(url, async (route) => {
      if (route.request().method() !== method) return route.fallback();
      sent++;
      await held;
      await route.fulfill({ status: 503, json: { code: 'test.unavailable' } });
    });
    return { sent: () => sent, letGo };
  }

  test('in a form, which Enter sends once', async ({ page }) => {
    await signIn(page, AHMED);
    await page.goto('/identity/roles/new');
    await page.locator('#nameAr').fill('دور');
    await page.locator('#nameEn').fill('Role that is refused');
    const request = await failing(page, /\/api\/v1\/identity\/roles$/, 'POST');
    const save = page.getByRole('button', { name: 'Save' });
    // Enter in a field presses the button too.
    await page.locator('#nameEn').press('Enter');
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await page.locator('#nameEn').press('Enter');
    await save.focus();
    await page.keyboard.press('Enter');
    await expect(save).toBeFocused();
    request.letGo();
    await expect(save).not.toHaveAttribute('aria-disabled', 'true');
    await expect(save).toBeFocused();
    expect(request.sent()).toBe(1);
  });

  test('in a dialog, which stays open', async ({ page }) => {
    await signIn(page, AHMED);
    await page.goto('/configuration/settings/global');
    const row = await settingRow(page, 'Localization', 'localization.weekStartDay');
    await row.getByRole('button', { name: 'Edit' }).click();
    const dialog = page.getByRole('dialog');
    await choose(dialog.locator('#setting-value'), 'Monday', { exact: true });
    const request = await failing(page, /\/configuration\/settings\//, 'PUT');
    const save = dialog.getByRole('button', { name: 'Save' });
    await save.focus();
    await page.keyboard.press('Enter');
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Enter');
    await dialog.getByRole('button', { name: 'Cancel' }).focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await save.focus();
    request.letGo();
    await expect(save).not.toHaveAttribute('aria-disabled', 'true');
    await expect(save).toBeFocused();
    expect(request.sent()).toBe(1);
  });
});
