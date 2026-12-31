import { Page } from '@playwright/test';
import { AHMED, ApiAs, asHeadSupervisor, code, expect, signIn, test } from '../support';

const deleteButton = (page: Page) => page.getByRole('button', { name: 'Delete' });
const openUsage = (page: Page) => page.getByRole('tab', { name: 'Usage' }).click();

// An entry added by mistake: nothing uses it, so the Head Supervisor deletes it from its own page.
test('the Head Supervisor adds a catalog entry and deletes it', async ({ page, request }) => {
  const entry = code('DEL');
  await asHeadSupervisor(page, request, 'delete');
  await page.goto('/catalog/disciplines/new');
  await page.locator('#code').fill(entry);
  await page.locator('#nameAr').fill(`ع ${entry}`);
  await page.locator('#nameEn').fill(`N ${entry}`);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: `N ${entry}` })).toBeVisible();

  await openUsage(page);
  await expect(page.getByText('Nothing uses this item.')).toBeVisible();
  await deleteButton(page).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Deleted.')).toBeVisible();

  await expect(page).toHaveURL(/\/catalog\/disciplines$/);
  await page.getByPlaceholder('Search by code or name').fill(entry);
  await expect(page.getByText('Nothing here yet.')).toBeVisible();
  await expect(page.getByRole('link', { name: entry })).toHaveCount(0);
});

// "Delete" stands in the menu of a row, and the menu is gone before the question. With the keyboard nobody loses their place.
test('the focus stays in the list when an entry is deleted from its menu with the keyboard', async ({
  page,
  request,
}) => {
  const api = await asHeadSupervisor(page, request, 'deletefocus');
  const both = code('DLF');
  const [first, second] = [`${both}A`, `${both}B`];
  for (const entry of [first, second]) {
    await api.post('/api/v1/catalog/disciplines', {
      code: entry,
      nameAr: `ع ${entry}`,
      nameEn: `N ${entry}`,
    });
  }
  const menuOf = (entry: string) => page.getByRole('button', { name: `Actions ${entry}` });
  const question = page.getByRole('dialog');
  /** Chooses "Delete", the last one in the menu, and waits for the question. */
  const ask = async () => {
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('End');
    await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(question).toBeFocused();
  };
  const confirm = async () => {
    await question.getByRole('button', { name: 'Confirm' }).focus();
    await page.keyboard.press('Enter');
  };

  await page.goto('/catalog/disciplines');
  await page.getByPlaceholder('Search by code or name').fill(both);
  await expect(page.getByRole('button', { name: /^Actions / })).toHaveCount(2);

  await menuOf(first).focus();
  await ask();
  await page.keyboard.press('Escape');
  await expect(question).toHaveCount(0);
  await expect(menuOf(first)).toBeFocused();

  await ask();
  await confirm();
  await expect(menuOf(first)).toHaveCount(0);
  await expect(menuOf(second)).toBeFocused();

  await ask();
  await confirm();
  await expect(menuOf(second)).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

// In use: the page names what uses the entry, and leaves only the way to deactivate it.
test('an entry in use shows its uses and cannot be deleted', async ({ page, request }) => {
  const api = await asHeadSupervisor(page, request, 'used');
  const make = async (segment: string, entry: string, rest: object = {}) =>
    (
      await api.post<{ id: string }>(`/api/v1/catalog/${segment}`, {
        code: entry,
        nameAr: `ع ${entry}`,
        nameEn: `N ${entry}`,
        ...rest,
      })
    ).id;
  const discipline = await make('disciplines', code('DSU'));
  await make('medical-categories', code('CTU'), { links: { disciplines: [discipline] } });

  await page.goto(`/catalog/disciplines/${discipline}`);
  await openUsage(page);
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Medical categories · Disciplines' }),
  ).toContainText('· 1');
  await expect(
    page.getByText('Items in use cannot be deleted. Deactivate it instead.'),
  ).toBeVisible();
  await expect(deleteButton(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Deactivate' })).toBeVisible();
});

// An administrator maintains the older lists, but only the Head Supervisor deletes from them.
test('an administrator maintains an older list without deleting from it', async ({
  page,
  request,
}) => {
  const entry = code('STR');
  const api = await ApiAs.signIn(request, AHMED);
  const { id } = await api.post<{ id: string }>('/api/v1/catalog/teaching-strategies', {
    code: entry,
    nameAr: `ع ${entry}`,
    nameEn: `N ${entry}`,
  });
  await signIn(page, AHMED);

  await page.goto('/catalog/teaching-strategies');
  await page.getByPlaceholder('Search by code or name').fill(entry);
  await page.getByRole('button', { name: `Actions ${entry}` }).click();
  await expect(page.getByRole('menuitem', { name: 'Deactivate' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Delete' })).toHaveCount(0);

  await page.goto(`/catalog/teaching-strategies/${id}`);
  await expect(page.getByRole('link', { name: 'Edit' })).toBeVisible();
  await openUsage(page);
  await expect(page.getByText('Nothing uses this item.')).toBeVisible();
  await expect(deleteButton(page)).toHaveCount(0);
});
