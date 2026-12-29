import { Page } from '@playwright/test';
import { ApiAs, asHeadSupervisor, code, expect, test } from '../support';

/** Makes a catalog entry whose names are its code, and answers with its id. */
async function make(api: ApiAs, segment: string, entry: string, rest: object = {}) {
  const { id } = await api.post<{ id: string }>(`/api/v1/catalog/${segment}`, {
    code: entry,
    nameAr: `ع ${entry}`,
    nameEn: `N ${entry}`,
    ...rest,
  });
  return id;
}

async function addFromTab(page: Page, tab: RegExp, entry: string) {
  await page.getByRole('tab', { name: tab }).click();
  await page.getByPlaceholder('Type to search').fill(entry);
  await page.getByRole('option', { name: entry }).click();
  await page.getByRole('button', { name: 'Add links' }).click();
  await expect(page.getByRole('row').filter({ hasText: entry })).toBeVisible();
}

// The page of a diagnosis: its links in tabs, the inherited ones marked and not removable there.
test('a diagnosis shows the links of its category and adds its own from a tab', async ({
  page,
  request,
}) => {
  const api = await asHeadSupervisor(page, request, 'links');
  const shared = code('DSA');
  const own = code('DSB');
  const sharedId = await make(api, 'disciplines', shared);
  await make(api, 'disciplines', own);
  const category = await make(api, 'medical-categories', code('CTL'), {
    links: { disciplines: [sharedId] },
  });
  const diagnosis = await make(api, 'medical-diagnoses', code('DXL'), { parentId: category });

  await page.goto(`/catalog/medical-diagnoses/${diagnosis}`);
  await expect(page.getByRole('tab', { name: 'Disciplines (1)' })).toBeVisible();
  await addFromTab(page, /^Disciplines/, own);
  await expect(page.getByRole('tab', { name: 'Disciplines (2)' })).toBeVisible();

  const inherited = page.getByRole('row').filter({ hasText: shared });
  await expect(inherited).toContainText('Inherited from the category');
  await expect(inherited.getByRole('button')).toHaveCount(0);

  await page.getByRole('button', { name: `Remove ${own}` }).click();
  await expect(page.getByRole('row').filter({ hasText: own })).toHaveCount(0);
  await expect(inherited).toBeVisible();
});

// The catalog gaps list: a gap opens the entry to fix, and is gone once the link is there.
test('a catalog gap is closed from the entry it opens', async ({ page, request }) => {
  const api = await asHeadSupervisor(page, request, 'gaps');
  const discipline = code('DSG');
  const diagnosis = code('DXG');
  await make(api, 'disciplines', discipline);
  const category = await make(api, 'medical-categories', code('CTG'));
  await make(api, 'medical-diagnoses', diagnosis, { parentId: category });

  await page.goto('/catalog/gaps?gap=NoDiscipline');
  await page.getByRole('link', { name: diagnosis }).click();
  const warning = page.getByText('No active discipline is linked.');
  await expect(warning).toBeVisible();
  await addFromTab(page, /^Disciplines/, discipline);
  await expect(warning).toHaveCount(0);

  await page.goto('/catalog/gaps?gap=NoDiscipline');
  await expect(page.getByRole('heading', { name: 'Catalog gaps' })).toBeVisible();
  await expect(page.locator('mat-progress-bar, app-skeleton')).toHaveCount(0);
  await expect(page.getByRole('link', { name: diagnosis })).toHaveCount(0);
});
