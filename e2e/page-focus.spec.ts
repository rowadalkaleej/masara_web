import { Locator, Page, devices } from '@playwright/test';
import { RANGES, deactivate } from './iep/iep-support';
import {
  AHMED,
  EVERY_BROWSER,
  SARA,
  asHeadSupervisor,
  chooseMore,
  choose,
  code,
  countTitles,
  expect,
  holdRequests,
  newSession,
  openMainMenu,
  openedDialog,
  pressAsInSafari,
  settingRow,
  signIn,
  switchBranch,
  test,
} from './support';

const title = (page: Page, name?: string | RegExp): Locator =>
  page.locator('main').getByRole('heading', { level: 1, name });

/** The outline that shows where the keyboard is. */
const outline = (element: Locator): Promise<string> =>
  element.evaluate((e) => getComputedStyle(e).outlineStyle);

/** As long as a page with more on it, so that it scrolls. */
const makeLong = (page: Page) => page.addStyleTag({ content: 'main { min-block-size: 3000px; }' });

/** A page that loads something shows so from the start. */
const settled = (page: Page) =>
  expect(page.locator('main :is(mat-progress-bar, app-skeleton)')).toHaveCount(0);

test('the tab says which page is open, in the language of the app, and never whose', async ({
  page,
}) => {
  await page.goto('/auth/sign-in');
  await expect(page).toHaveTitle('Sign in · Masara');
  await signIn(page, AHMED);
  await expect(page).toHaveTitle('Home · Masara');
  await page.locator('app-sidebar').getByRole('link', { name: 'Users', exact: true }).click();
  await expect(page).toHaveTitle('Users · Masara');
  await page.getByRole('row').nth(1).getByRole('link').first().click();
  await expect(page).toHaveTitle('User · Masara');
  await page.getByRole('button', { name: 'العربية' }).click();
  await expect(page).toHaveTitle('المستخدم · مسارة');
  await page.goto('/nowhere');
  await expect(page).toHaveTitle('الصفحة غير موجودة · مسارة');
});

test.describe('the title of a page that opens gets the focus', { tag: EVERY_BROWSER }, () => {
  test('from the menu, from a link of the page and with "Back", and is read once', async ({
    page,
  }) => {
    await signIn(page, AHMED);
    const read = await countTitles(page);
    const menu = await openMainMenu(page);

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
    isMobile,
  }) => {
    const head = await asHeadSupervisor(page, request, 'page-focus');
    // One that a failed run left.
    await deactivate(head, RANGES, 'PGF');
    const entry = code('PGF');
    // Far above the age of any student.
    const { id } = await head.post<{ id: string }>(RANGES, {
      ...{ code: entry, nameAr: `ع ${entry}`, nameEn: `N ${entry}` },
      attributes: { startMonths: 1160, endMonths: 1170 },
    });
    await page.goto(`/catalog/age-ranges/${id}`);
    if (isMobile) await chooseMore(page, 'Delete');
    else await page.getByRole('button', { name: 'Delete', exact: true }).click();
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

test(
  'a menu that is closed at once leaves the focus on its button',
  { tag: EVERY_BROWSER },
  async ({ page }) => {
    await signIn(page, AHMED);
    const button = page.locator('app-header button.user');
    await button.focus();
    // Both in one task, so that the browser draws nothing in between.
    await button.evaluate((element: HTMLElement) => {
      element.click();
      const escape = new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true });
      document.activeElement!.dispatchEvent(escape);
    });
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(button).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitem').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
  },
);

test.describe('on a phone', { tag: EVERY_BROWSER }, () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('the menu closes, and the title of the page gets the focus', async ({ page }) => {
    await signIn(page, AHMED);
    await page.locator('#nav-toggle').click();
    const menu = page.locator('app-sidebar');
    // Until the menu is drawn, "Enter" would press the button that opened it once more.
    await expect(menu.getByRole('link').first()).toBeFocused();
    const users = menu.getByRole('link', { name: 'Users', exact: true });
    await users.press('Enter');
    await expect(users).toBeHidden();
    await expect(title(page, 'Users')).toBeFocused();
  });
});

test.describe('the first page that opens', { tag: EVERY_BROWSER }, () => {
  test('moves nothing, also when the app goes on to "Page not found" by itself', async ({
    page,
  }) => {
    await signIn(page, AHMED);
    const unknown = '/identity/users/00000000-0000-4000-8000-000000000000';
    await page.goto(unknown);
    await expect(title(page, 'Page not found')).toBeVisible();
    await settled(page);
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);

    // From here on somebody is there.
    await page.keyboard.press('Tab');
    await page.locator('main').getByRole('link').press('Enter');
    await expect(title(page, 'Page not found')).toHaveCount(0);
    await expect(title(page)).toBeFocused();
  });
});

test(
  'a page that fails to load has a title, and "Try again" gives the focus to the one that comes',
  { tag: EVERY_BROWSER },
  async ({ page }) => {
    await signIn(page, AHMED);
    await page.goto('/identity/users');
    const person = page.getByRole('row').nth(1).getByRole('link').first();
    const request = await holdRequests(page, /\/api\/v1\/identity\/users\/[\w-]{36}$/, 'GET');
    await person.press('Enter');
    await expect.poll(request.sent).toBe(1);
    request.refuse();
    const again = page.getByRole('button', { name: 'Try again' });
    await expect(again).toBeVisible();
    await expect(title(page, 'Users')).toBeFocused();

    await again.press('Enter');
    await expect(again).toHaveCount(0);
    await expect(title(page, 'Users')).toHaveCount(0);
    await expect(title(page)).toBeFocused();
  },
);

test(
  'a title that comes late does not pull back who has scrolled',
  { tag: EVERY_BROWSER },
  async ({ page, isMobile }) => {
    test.skip(isMobile, 'A phone has no wheel, and a swipe counts as a press on the page.');
    await signIn(page, AHMED);
    await page.goto('/identity/users');
    const person = page.getByRole('row').nth(1).getByRole('link').first();
    const request = await holdRequests(page, /\/api\/v1\/identity\/users\/[\w-]{36}$/, 'GET');
    await person.click();
    await expect.poll(request.sent).toBe(1);
    await expect(page.locator('main app-skeleton').first()).toBeVisible();
    await makeLong(page);
    await page.mouse.move(600, 300);
    await page.mouse.wheel(0, 600);
    const scrolled = () => page.evaluate(() => document.documentElement.scrollTop);
    await expect.poll(scrolled).toBe(600);
    const before = await scrolled();
    request.release();
    await expect(title(page)).toBeFocused();
    expect(await scrolled()).toBe(before);
  },
);

test.describe(
  'a button that waits keeps the focus when its request fails',
  { tag: EVERY_BROWSER },
  () => {
    test('in a form, which Enter sends once', async ({ page }) => {
      await signIn(page, AHMED);
      await page.goto('/identity/roles/new');
      await page.locator('#nameAr').fill('دور');
      await page.locator('#nameEn').fill('Role that is refused');
      const request = await holdRequests(page, /\/api\/v1\/identity\/roles$/, 'POST');
      const save = page.getByRole('button', { name: 'Save' });
      // Enter in a field presses the button too.
      await page.locator('#nameEn').press('Enter');
      await expect(save).toHaveAttribute('aria-disabled', 'true');
      await page.locator('#nameEn').press('Enter');
      await save.focus();
      await page.keyboard.press('Enter');
      await expect(save).toBeFocused();
      request.refuse();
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
      const request = await holdRequests(page, /\/configuration\/settings\//, 'PUT');
      const save = dialog.getByRole('button', { name: 'Save' });
      await save.focus();
      await page.keyboard.press('Enter');
      await expect(save).toHaveAttribute('aria-disabled', 'true');
      await page.keyboard.press('Enter');
      await dialog.getByRole('button', { name: 'Cancel' }).focus();
      await page.keyboard.press('Enter');
      await expect(dialog).toBeVisible();
      await save.focus();
      request.refuse();
      await expect(save).not.toHaveAttribute('aria-disabled', 'true');
      await expect(save).toBeFocused();
      expect(request.sent()).toBe(1);
    });

    test('and the page still scrolls when a swipe starts on it', async ({
      browser,
      browserName,
    }) => {
      test.skip(
        browserName !== 'chromium',
        'Only Chromium lets a test swipe, with its own protocol.',
      );
      const page = await newSession(browser, 'en', devices['Pixel 7']);
      await signIn(page, AHMED);
      await page.goto('/identity/roles/new');
      const save = page.getByRole('button', { name: 'Save' });
      await expect(save).toBeVisible();
      await makeLong(page);
      const cdp = await page.context().newCDPSession(page);
      /** How far the page moves with a swipe that starts on the button. */
      const swipe = async () => {
        await save.evaluate((button) => button.scrollIntoView({ block: 'center' }));
        const top = () => page.evaluate(() => document.documentElement.scrollTop);
        const before = await top();
        const { x, y, width, height } = (await save.boundingBox())!;
        const finger = { x: x + width / 2, y: y + height / 2 };
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] });
        for (let moved = 20; moved <= 200; moved += 20) {
          const touchPoints = [{ ...finger, y: finger.y - moved }];
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        return (await top()) - before;
      };
      expect(await swipe()).toBeGreaterThan(50);

      await page.locator('#nameAr').fill('دور');
      await page.locator('#nameEn').fill('Role that is refused');
      const request = await holdRequests(page, /\/api\/v1\/identity\/roles$/, 'POST');
      await save.tap();
      await expect(save).toHaveAttribute('aria-disabled', 'true');
      request.refuse();
      await expect(save).not.toHaveAttribute('aria-disabled', 'true');
      expect(await swipe()).toBeGreaterThan(50);
      await page.context().close();
    });
  },
);

test.describe('in Safari, where a button that is pressed gets no focus from the browser', () => {
  test.beforeEach(({ page }) => pressAsInSafari(page));

  test('a dialog gives the focus back, without the outline of the keyboard', async ({ page }) => {
    await signIn(page, AHMED);
    await page.goto('/configuration/settings/global');
    const row = await settingRow(page, 'Localization', 'localization.weekStartDay');
    const edit = row.getByRole('button', { name: 'Edit' });
    await edit.click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(edit).toBeFocused();
    expect(await outline(edit)).toBe('none');
  });

  test('"Try again" gives the focus to the title that comes', async ({ page }) => {
    await signIn(page, AHMED);
    await page.goto('/identity/users');
    const request = await holdRequests(page, /\/api\/v1\/identity\/users\/[\w-]{36}$/, 'GET');
    await page.getByRole('row').nth(1).getByRole('link').first().click();
    await expect.poll(request.sent).toBe(1);
    request.refuse();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(title(page, 'Users')).toHaveCount(0);
    await expect(title(page)).toBeFocused();
  });
});

/** Presses the key up to so many times, and says in how many places the focus was before it came to the buttons at the bottom. */
async function placesInView(page: Page, key: string, times: number): Promise<number> {
  const save = page.getByRole('button', { name: 'Save' });
  await expect(save).toBeInViewport();
  for (let places = 0; places < times; places++) {
    await page.keyboard.press(key);
    const isAtBar = await save.evaluate((button) =>
      button.closest('.bar')!.contains(document.activeElement),
    );
    if (isAtBar) return places;
    // WebKit scrolls a moment after the focus has moved.
    await expect
      .poll(() =>
        save.evaluate((button) => {
          const active = document.activeElement!;
          const bar = button.closest('.bar')!;
          const covered = active.getBoundingClientRect().bottom - bar.getBoundingClientRect().top;
          return covered > 0 ? `${active.tagName} ${active.id}: ${Math.round(covered)} px` : null;
        }),
      )
      .toBeNull();
  }
  return times;
}

test.describe('what the keyboard reaches is not behind the buttons that stay at the bottom', () => {
  test.use({ viewport: { width: 900, height: 500 } });

  test('of a form', { tag: EVERY_BROWSER }, async ({ page, request }) => {
    await asHeadSupervisor(page, request, 'page-focus-bottom');
    await page.goto('/catalog/checklists/new');
    await title(page).focus();
    expect(await placesInView(page, 'Tab', 40)).toBeGreaterThan(5);
  });

  test(
    'of a grid, where they come with the first change',
    { tag: EVERY_BROWSER },
    async ({ page }) => {
      await signIn(page, SARA);
      await switchBranch(page, /Riyadh/);
      await page.goto('/catalog/branch-services');
      await page.getByRole('tab', { name: 'Services' }).click();
      const cells = page.locator('button[data-cell]');
      await cells.first().click();
      expect(await cells.count()).toBeGreaterThan(8);
      await placesInView(page, 'ArrowDown', await cells.count());
    },
  );
});

test(
  'Enter in a field that is refused leaves the focus there',
  { tag: EVERY_BROWSER },
  async ({ page }) => {
    await page.goto('/auth/sign-in');
    await page.locator('#email').fill(AHMED);
    await page.locator('#password').fill('Wrong-password-1');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toBeVisible();
    await expect(page.locator('#password')).toBeFocused();
  },
);

test(
  'an entry that is moved with its arrow keeps the focus, to the end of the list and there too',
  { tag: EVERY_BROWSER },
  async ({ page }) => {
    await signIn(page, AHMED);
    await page.goto('/education/stages');
    await page.getByRole('button', { name: 'Reorder', exact: true }).click();
    const dialog = await openedDialog(page);
    const names = dialog.locator('li .name');
    await expect(names.nth(2)).toBeVisible();
    const before = await names.allInnerTexts();
    const last = before.length - 1;
    const down = dialog.getByRole('button', { name: `Move down · ${before[0]}`, exact: true });
    await down.focus();
    for (let place = 1; place <= last; place++) {
      await page.keyboard.press('Enter');
      await expect(names.nth(place)).toHaveText(before[0]);
      await expect(down).toBeFocused();
    }
    await page.keyboard.press('Enter');
    await expect(names).toHaveText([...before.slice(1), before[0]]);
    await expect(down).toBeFocused();
    await expect(down).toHaveAccessibleDescription('Already the last');
    await expect(page.locator('.cdk-live-announcer-element')).toHaveText(
      `${before[0]} is now number ${last + 1} of ${last + 1}.`,
    );
    await dialog.getByRole('button', { name: 'Cancel' }).click();
  },
);
