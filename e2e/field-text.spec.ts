import type { Page } from '@playwright/test';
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
