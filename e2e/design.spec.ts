import { Page } from '@playwright/test';
import { startedDraft } from './iep/iep-support';
import {
  AHMED,
  ApiAs,
  MOHAMED,
  applicant,
  expect,
  expectNoViolations,
  openYear,
  signIn,
  test,
} from './support';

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
  '/configuration/settings/branch',
  '/configuration/history',
  '/education/academic-years',
  '/education/groups',
  '/education/teachers',
  '/education/assignments',
  '/education/grade-subjects',
  '/students',
  '/students/new',
  '/students/parents',
  '/students/scores',
  '/students/results',
  '/catalog',
  '/catalog/skill-items',
  '/catalog/skill-items/new',
  '/catalog/branch-services',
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

    for (const table of document.querySelectorAll('table')) {
      const head = table.querySelector('thead th');
      const navy = 'rgb(38, 64, 137)';
      const drawn = (el: Element) => getComputedStyle(el).backgroundColor;
      if (head && drawn(head) !== navy && drawn(head.parentElement!) !== navy) {
        found.push(`another header on ${name(table)}`);
      }
      if (table.offsetWidth > root.clientWidth && !table.matches('.grid-table')) {
        found.push(`cut off: ${name(table)}`);
      }
      const cells = document.createTreeWalker(table, NodeFilter.SHOW_TEXT);
      while (cells.nextNode()) {
        if (!/^\D{0,3}\d+\D.*\d\d:\d\d/.test(cells.currentNode.textContent!.trim())) continue;
        const range = document.createRange();
        range.selectNodeContents(cells.currentNode);
        if (new Set([...range.getClientRects()].map((line) => Math.round(line.top))).size > 1) {
          found.push(`a time on two lines: ${name(cells.currentNode.parentElement!)}`);
        }
      }
    }

    // A search box says with its icon what it is. Every other field of a filter bar has its name above it.
    for (const field of document.querySelectorAll('.toolbar mat-form-field')) {
      if (field.querySelector('mat-icon[svgicon=search]')) continue;
      const label = field.closest('.filter')?.querySelector<HTMLElement>('.filter-label');
      const text = label?.innerText.trim() ?? '';
      if (!text || label!.getBoundingClientRect().bottom > field.getBoundingClientRect().top) {
        found.push(`no label above ${name(field)}`);
        continue;
      }
      const input = field.querySelector('input');
      const said = input
        ? input.type === 'date' || input.value || input.placeholder
        : field.querySelector('.mat-mdc-select-value')?.textContent?.trim();
      if (!said || said === text) found.push(`«${text}» does not say what it shows`);
    }

    // The open tab has a line under it, and a tab is as wide as its text. The steps of a form are something else.
    for (const tab of document.querySelectorAll<HTMLElement>(
      'main [role=tab]:not(mat-step-header)',
    )) {
      const text = document.createRange();
      text.selectNodeContents(tab.querySelector('.mdc-tab__text-label') ?? tab);
      const spare = tab.offsetWidth - text.getBoundingClientRect().width;
      if (spare > 34) found.push(`${Math.round(spare)} px to spare in ${name(tab)}`);
      if (tab.getAttribute('aria-selected') !== 'true') continue;
      const line = getComputedStyle(tab.querySelector('.mdc-tab-indicator__content') ?? tab);
      if (line.borderTopWidth !== '3px' || line.borderTopColor !== 'rgb(38, 64, 137)') {
        found.push(`no navy line of 3 px under ${name(tab)}`);
      }
    }

    for (const part of document.querySelectorAll('mat-paginator *')) {
      const isText = [...part.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      const size = parseFloat(getComputedStyle(part).fontSize);
      if (isText && size < 12) found.push(`${size} px in the paging bar: ${name(part)}`);
    }
    return found;
  });
}

test.describe('in Arabic', () => {
  test.use({ language: 'ar' });

  for (const width of [1440, 390]) {
    test(`the main pages keep the design rules at ${width} px`, async ({ page, request }) => {
      test.setTimeout(180_000);
      const year = await openYear(await ApiAs.signIn(request, AHMED));
      await page.setViewportSize({ width, height: 900 });
      await signIn(page, AHMED);
      const wrong: string[] = [];
      for (const path of [...PAGES, `/education/academic-years/${year.id}`]) {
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

  test('on a phone, a row of a list is a card with its labels', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await signIn(page, AHMED);
    await page.goto('/organization/branches');
    const row = page.getByRole('row').filter({ hasText: 'RUH' });
    const cells = row.getByRole('cell');
    await expect(cells.first()).toContainText('RUH');
    const box = async (cell: number) => (await cells.nth(cell).boundingBox())!;
    for (const cell of [0, 1, 2, 3, 4]) {
      expect((await box(cell)).y + (await box(cell)).height).toBeLessThanOrEqual(
        (await box(cell + 1)).y + 1,
      );
    }
    // The label is drawn by the style sheet: the heading of the column says it to a screen reader.
    const label = await cells.nth(2).evaluate((cell) => getComputedStyle(cell, '::before').content);
    expect(label).toContain('المدينة');
    await expect(page.getByRole('columnheader', { name: 'المدينة' })).toBeAttached();
    await row.getByRole('button', { name: 'إجراءات' }).click();
    await expect(page.getByRole('menuitem')).toBeVisible();
  });

  test('a list can be sorted on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await signIn(page, AHMED);
    await page.goto('/organization/branches');
    await expect(page.getByRole('row').filter({ hasText: 'RUH' })).toBeVisible();
    const sorted = page.waitForRequest((request) => request.url().includes('sort=city'));
    await page.getByRole('columnheader', { name: 'المدينة' }).click();
    await sorted;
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

/** That the list of the sections works on this page: always in sight, with the current section marked and in sight in it. */
async function keepsItsSections(page: Page): Promise<void> {
  const list = page.locator('app-section-list nav');
  const entries = list.getByRole('button');
  const current = list.locator('[aria-current=true]');
  await expect(current).toHaveText((await entries.first().textContent())!);

  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect(current).toHaveText((await entries.last().textContent())!);
  await expect(current).toBeInViewport({ ratio: 1 });

  const third = entries.nth(2);
  await third.click();
  await expect(third).toHaveAttribute('aria-current', 'true');
  await expect(current).toHaveCount(1);
  await expect(third).toBeInViewport({ ratio: 1 });
  // The title has the focus, and nothing covers it.
  const isFree = await page.evaluate(() => {
    const title = document.activeElement!;
    const { x, y, width, height } = title.getBoundingClientRect();
    return title.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  });
  expect(isFree).toBe(true);
}

test.describe('a page with a list of its sections', () => {
  test.describe('in Arabic', () => {
    test.use({ language: 'ar' });

    test('the file of a student is read as text, and its form keeps Save in reach', async ({
      page,
      request,
    }) => {
      const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'DesignFile');
      await signIn(page, AHMED);
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/students/${studentId}`);
        await page.getByRole('tab', { name: 'البيانات الشخصية' }).click();
        const personal = page.locator('app-file-personal');
        await expect(personal.locator('dt').first()).toBeVisible();
        await expect(personal.locator('input')).toHaveCount(0);
        expect(await faults(page), `text at ${width} px`).toEqual([]);
        await keepsItsSections(page);
        await expectNoViolations(page, `the file as text at ${width} px`);

        await personal.getByRole('button', { name: 'تعديل' }).click();
        await expect(personal.locator('#nameAr-first')).toBeFocused();
        for (const name of ['حفظ', 'إلغاء']) {
          await expect(personal.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
        }
        expect(await faults(page), `form at ${width} px`).toEqual([]);
        await keepsItsSections(page);
        await expectNoViolations(page, `the file as a form at ${width} px`);
      }
    });
  });

  test('an IEP shows all its sections and what its activation needs', async ({
    page,
    request,
    browser,
  }) => {
    test.setTimeout(180_000);
    const { iepId } = await startedDraft(
      { page, request, browser },
      { about: 'DesignIep', email: 'design-iep', discipline: 'DI', service: 'E2EDES' },
    );
    // The way to the Draft goes through pages in English.
    await page.getByRole('button', { name: 'العربية' }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/iep/ieps/${iepId}`);
      await expect(page.locator('app-care-team-card')).toBeVisible();
      const needs = page.locator('app-activation-needs');
      await expect(needs.getByRole('heading')).toHaveText('ما يلزم قبل التفعيل: 3');
      expect(await faults(page), `at ${width} px`).toEqual([]);
      await keepsItsSections(page);
      await expectNoViolations(page, `the IEP at ${width} px`);

      await needs.getByRole('button', { name: 'لم يُختر مكان التعلم.' }).click();
      await expect(page.getByRole('heading', { name: 'مكان التعلم' })).toBeFocused();
    }
  });
});
