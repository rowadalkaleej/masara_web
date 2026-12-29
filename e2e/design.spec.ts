import { Page } from '@playwright/test';
import { AHMED, MOHAMED, expect, signIn, test } from './support';

/**
 * The design rules that only a browser can see, on the main pages in Arabic, at the width of a desktop and of a phone. Each fault that
 * is found is named with its place on the page.
 */
const PAGES = [
  '/home',
  '/organization',
  '/organization/branches',
  '/identity/users',
  '/identity/users/new',
  '/identity/roles',
  '/identity/security-activity',
  '/configuration',
  '/configuration/history',
  '/education/academic-years',
  '/education/groups',
  '/students',
  '/students/new',
  '/students/scores',
  '/catalog',
  '/catalog/skill-items',
  '/catalog/skill-items/new',
  '/notifications/templates',
  '/notifications/deliveries',
  '/me',
  '/me/sessions',
];

/** What is wrong on the page as it stands. */
function faults(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    const name = (el: Element) =>
      `${el.tagName.toLowerCase()}.${el.className?.toString().split(' ')[0] ?? ''} «${(el.textContent ?? '').trim().slice(0, 40)}»`;
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth + 1) {
      found.push(`the page is ${root.scrollWidth - root.clientWidth} px too wide`);
    }
    // Material draws a field for the direction of the page: another one around it tears the border.
    for (const field of document.querySelectorAll('mat-form-field')) {
      if (getComputedStyle(field).direction !== root.dir) found.push(`direction of ${name(field)}`);
    }
    // A value stands under its label. Only its characters run left to right where they are English, numbers or codes.
    const typed = 'input:not([type=checkbox], [type=radio], [type=file], [type=hidden]), textarea';
    for (const input of document.querySelectorAll<HTMLElement>(typed)) {
      const { direction, textAlign } = getComputedStyle(input);
      const side = { start: ['left', 'right'], end: ['right', 'left'] }[textAlign];
      const stands = side ? side[direction === 'rtl' ? 1 : 0] : textAlign;
      if (stands !== (root.dir === 'rtl' ? 'right' : 'left')) {
        found.push(`text at the ${stands} of ${input.id || input.getAttribute('aria-label')}`);
      }
    }
    for (const card of document.querySelectorAll('.card + .card')) {
      const box = getComputedStyle(card.parentElement!);
      if (
        /grid|flex/.test(box.display) &&
        parseFloat(box.rowGap) > 0 &&
        parseFloat(getComputedStyle(card).marginBlockStart) > 0
      ) {
        found.push(`margin and gap above ${name(card)}`);
      }
    }
    // Such as `notifications.keys.parents_invited`: a text that has no translation.
    const key = /^[a-z][A-Za-z]+(\.[A-Za-z][\w-]*){2,}$/;
    const codes = 'code, .mono, [dir=ltr], bdi, input';
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const text = texts.currentNode.textContent!.trim();
      if (key.test(text) && !texts.currentNode.parentElement!.closest(codes)) {
        found.push(`no text for ${text}`);
      }
    }
    if (document.querySelectorAll('app-sidebar a.on').length > 1) found.push('two active entries');
    return found;
  });
}

test.describe('in Arabic', () => {
  test.use({ language: 'ar' });

  for (const width of [1440, 390]) {
    test(`the main pages keep the design rules at ${width} px`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width, height: 900 });
      await signIn(page, AHMED);
      const wrong: string[] = [];
      for (const path of PAGES) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        // What the page still reads comes in now. A page that keeps a connection open never gets idle.
        await page.waitForLoadState('networkidle', { timeout: 2_000 }).catch(() => undefined);
        wrong.push(...(await faults(page)).map((fault) => `${path}: ${fault}`));
      }
      expect(wrong).toEqual([]);
    });
  }

  test('the English name stands in the order of the Arabic one, below it', async ({ page }) => {
    await signIn(page, AHMED);
    await page.goto('/students/new');
    const x = async (id: string) => Math.round((await page.locator(id).boundingBox())!.x);
    await expect(page.locator('#nameEn-first')).toBeVisible();
    for (const part of ['first', 'father', 'grandfather', 'family']) {
      expect(Math.abs((await x(`#nameEn-${part}`)) - (await x(`#nameAr-${part}`)))).toBeLessThan(2);
    }
  });

  test('the count stands beside the bell', async ({ page }) => {
    await page.route('**/v1/notifications/me?*', (route) =>
      route.fulfill({ json: { unreadCount: 120, page: { items: [] } } }),
    );
    await signIn(page, AHMED);
    const bell = page.locator('app-notification-bell');
    const count = (await bell.locator('.badge').boundingBox())!;
    const icon = (await bell.locator('mat-icon').boundingBox())!;
    const width = Math.min(count.x + count.width, icon.x + icon.width) - Math.max(count.x, icon.x);
    const height =
      Math.min(count.y + count.height, icon.y + icon.height) - Math.max(count.y, icon.y);
    // It may touch the corner of the icon, as such counts do.
    expect(Math.max(0, width) * Math.max(0, height)).toBeLessThan(icon.width * icon.height * 0.2);
    expect(count.x).toBeGreaterThanOrEqual(0);
  });
});

test('in English the text of a field sits at the left, also Arabic text', async ({ page }) => {
  await signIn(page, AHMED);
  for (const path of ['/students/new', '/identity/roles/new', '/me']) {
    await page.goto(path);
    await expect(page.locator('input:not([type=file])').first()).toBeVisible();
    expect(await faults(page), path).toEqual([]);
  }
});

test('the main menu stands in groups, on a desktop and in the drawer of a phone', async ({
  page,
}) => {
  await signIn(page, AHMED);
  const menu = page.locator('app-sidebar').getByRole('navigation');
  const inGroup = (name: string) => menu.getByRole('list', { name, exact: true }).getByRole('link');
  const groups = async () => {
    await expect(menu.getByRole('link').first()).toHaveText('Home');
    await expect(inGroup('Students and education').first()).toHaveText('Students');
    await expect(inGroup('Organization')).toHaveText([
      'Organization',
      'Users',
      'Roles & permissions',
      'Security activity',
    ]);
    await expect(inGroup('System').last()).toHaveText('Configuration');
    // He holds every permission, but is no guardian.
    await expect(menu.getByRole('link', { name: 'My children' })).toHaveCount(0);
    await expect(menu.getByRole('link', { name: 'My contact details' })).toHaveCount(0);
  };
  await groups();

  await page.setViewportSize({ width: 390, height: 800 });
  await page.locator('#nav-toggle').click();
  await groups();
  await page.keyboard.press('Tab');
  await expect(inGroup('Students and education').first()).toBeFocused();
});

test('the catalog starts with a page of its lists, and each has the full width and a way back', async ({
  page,
}) => {
  await signIn(page, AHMED);
  await page.goto('/catalog');
  await page.locator('#catalog-search').fill('goal');
  await page.getByRole('main').getByRole('link', { name: 'Goals' }).first().click();
  await expect(page).toHaveURL(/\/catalog\/goals/);
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toHaveText('Goals');
  await expect(page.locator('#module-nav')).toHaveCount(0);

  const above = page.getByRole('navigation', { name: 'Pages above this one' }).getByRole('link');
  await expect(above).toHaveText(['Special Education Catalog']);
  const link = (await above.boundingBox())!;
  expect(link.height).toBeGreaterThanOrEqual(24);
  expect(link.y + link.height).toBeLessThanOrEqual((await title.boundingBox())!.y + 1);
  // The list begins where the page does.
  const main = (await page.getByRole('main').boundingBox())!;
  const table = (await page.locator('app-data-table').first().boundingBox())!;
  expect(main.width - table.width).toBeLessThan(80);

  await above.click();
  await expect(page).toHaveURL(/\/catalog$/);
  await expect(page.locator('#catalog-search')).toBeVisible();
});

test('the address of the IEP module leads to a page with a title', async ({ page }) => {
  await signIn(page, MOHAMED);
  await page.goto('/iep');
  await expect(page).not.toHaveURL(/\/iep$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
