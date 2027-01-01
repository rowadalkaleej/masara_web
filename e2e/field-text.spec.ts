import type { Locator, Page } from '@playwright/test';
import { guardianOf } from './diagnosis/guardian-support';
import {
  AHMED,
  ApiAs,
  EVERY_BROWSER,
  HESSA,
  MOHAMED,
  applicant,
  asHeadSupervisor,
  expect,
  signIn,
  test,
} from './support';

/** The sizes of the text in all fields of the page that are typed in or picked from, once those of these kinds are there. */
async function sizes(page: Page, kinds: string[]): Promise<string[]> {
  for (const kind of kinds) await expect(page.locator(kind).first()).toBeVisible();
  return page.evaluate(() => {
    const fields = document.querySelectorAll(
      'input:not([type=checkbox], [type=radio], [type=file]), textarea, select, .mat-mdc-select:not(mat-paginator *)',
    );
    return [...new Set([...fields].map((field) => getComputedStyle(field).fontSize))].sort();
  });
}

/** An iPhone zooms in on a field that gets the focus and whose text is smaller than 16 px, and stays so. */
test(
  'the text in a field is 16 px where one types with a finger, and 14 px on a computer',
  { tag: EVERY_BROWSER },
  async ({ page, request, isMobile }) => {
    test.setTimeout(120_000);
    const expected = [isMobile ? '16px' : '14px'];
    const ahmed = await ApiAs.signIn(request, AHMED);
    const studentId = await applicant(ahmed, 'FieldText');
    await guardianOf(request, ahmed, studentId, 'field-text-father', 276);

    await signIn(page, AHMED);
    await page.goto('/identity/users');
    expect(await sizes(page, ['input', '.toolbar mat-select']), 'a list').toEqual(expected);
    await page.goto(`/students/${studentId}`);
    await page.getByRole('tab', { name: 'Personal', exact: true }).click();
    await page.locator('app-file-personal').getByRole('button', { name: 'Edit' }).click();
    const form = ['app-date-field input', 'app-file-personal mat-select'];
    expect(await sizes(page, form), 'a form').toEqual(expected);
    await page.goto('/catalog/evaluation-scales/new');
    expect(await sizes(page, ['td input', 'textarea']), 'a table to fill in').toEqual(
      isMobile ? expected : ['13px', '14px'],
    );
    await page.context().clearCookies();
    await asHeadSupervisor(page, request, 'field-text');
    await page.goto('/catalog/checklists/new');
    expect(await sizes(page, ['#attr-discipline']), 'a picker').toEqual(expected);

    await page.context().clearCookies();
    await signIn(page, HESSA);
    await page.goto(`/conversations/new?studentId=${studentId}`);
    expect(await sizes(page, ['textarea']), 'a message').toEqual(expected);
    await page.context().clearCookies();
    await signIn(page, MOHAMED);
    expect(await sizes(page, ['.search input']), 'the search on the home page').toEqual(expected);
  },
);

/**
 * Whether the field shows all of its letters: it looks the same once its text has more room, without being moved. A browser cuts off
 * what stands out of the line, and below it stand the dots of ي and the hamza of إ.
 */
async function showsAllOf(field: Locator): Promise<boolean> {
  const frame = field.locator(
    'xpath=ancestor-or-self::*[self::mat-form-field or self::input][last()]',
  );
  /** What stands inside the border: its corners can change by themselves. */
  const inside = async () => {
    const box = (await frame.boundingBox())!;
    const clip = { x: box.x + 4, y: box.y + 4, width: box.width - 8, height: box.height - 8 };
    return field.page().screenshot({ clip });
  };
  await field.scrollIntoViewIfNeeded();
  const before = await inside();
  // WebKit cuts off the hint by itself.
  await field.page().addStyleTag({ content: '::placeholder { overflow: visible !important; }' });
  await field.evaluate((element: HTMLElement) => {
    const value = element.querySelector<HTMLElement>('.mat-mdc-select-value');
    const text = value ?? element;
    const now = getComputedStyle(text);
    const more = (size: string, by: number) => `${parseFloat(size) + by}px`;
    const border = 2 * parseFloat(now.borderTopWidth);
    if (border) {
      // The line fills a field that has a border of its own. WebKit cuts it off where the height is fixed.
      text.style.lineHeight = `${text.getBoundingClientRect().height - border}px`;
      text.style.paddingBlock = '0';
      text.style.blockSize = 'auto';
      return;
    }
    if (value) text.style.paddingBlock = more(now.paddingTop, 12);
    else text.style.lineHeight = more(now.lineHeight, 24);
    text.style.marginBlock = more(now.marginTop, -12);
  });
  return before.equals(await inside());
}

test.describe('in Arabic', () => {
  test.use({ language: 'ar' });

  test(
    'a field shows the letters that reach far below the line',
    { tag: EVERY_BROWSER },
    async ({ page }) => {
      const words = 'أي إجراء يلي';
      const expectAllOf = async (field: Locator, name: string) => {
        await field.fill(words);
        await field.blur();
        expect.soft(await showsAllOf(field), name).toBe(true);
      };

      await signIn(page, AHMED);
      await page.goto('/identity/users');
      const search = page.locator('.toolbar input').first();
      await expect(search).toBeVisible();
      expect.soft(await showsAllOf(search), 'the hint in a search').toBe(true);
      const status = page.locator('.toolbar mat-select').first();
      await status.locator('.mat-mdc-select-min-line').evaluate((text, value) => {
        text.textContent = value;
      }, words);
      expect.soft(await showsAllOf(status), 'a select').toBe(true);

      await page.goto('/catalog/evaluation-scales/new');
      await expectAllOf(page.locator('app-form-field input').nth(1), 'a form');
      const inTable = page.getByRole('textbox', { name: 'الاسم (عربي) 1', exact: true });
      await expectAllOf(inTable, 'a table to fill in');

      await page.context().clearCookies();
      await signIn(page, MOHAMED);
      await expectAllOf(page.locator('.search input'), 'the search on the home page');
    },
  );
});
