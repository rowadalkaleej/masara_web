import AxeBuilder from '@axe-core/playwright';
import { Page } from '@playwright/test';
import { AHMED, ApiAs, expect, run, signIn, test } from '../support';

/**
 * Diagnosis v2 step 1 (frontend.md §6): the supervisor builds a three-level category tree, adds a diagnosis with
 * three classifications, activates it and links it to a teacher; deleting what is in use shows the "delete them
 * first" message; a teacher sees the screens read-only; axe checks on the tree, list and form in both languages.
 * Ahmed (Organization Administrator) holds the manage permission. Every name and code here is made up.
 */

const EDU = '/api/v1/education';
const tag = run
  .toUpperCase()
  .replace(/[^A-Z0-9]/g, '')
  .slice(-6);

async function expectNoViolations(page: Page, where: string): Promise<void> {
  // A toast keeps its message hidden from screen readers until it is announced: wait for that first.
  await expect(page.locator('mat-snack-bar-container div[aria-hidden="true"] button')).toHaveCount(
    0,
  );
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const found = results.violations.map(
    (v) =>
      `${where}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(' ')} ${v.nodes[0]?.html.slice(0, 300)}`,
  );
  expect(found, found.join('\n')).toEqual([]);
}

async function fillCategory(page: Page, code: string, name: string): Promise<void> {
  const dialog = page.getByRole('dialog');
  await dialog.locator('#cat-code').fill(code);
  await dialog.locator('#cat-nameAr').fill(`فئة ${name}`);
  await dialog.locator('#cat-nameEn').fill(name);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
}

function row(page: Page, code: string) {
  return page.getByRole('row').filter({ hasText: code });
}

async function rowMenu(page: Page, code: string, item: string): Promise<void> {
  await row(page, code).getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: item }).click();
}

async function branchId(api: ApiAs): Promise<string> {
  const branches = await api.get<{ id: string; isActive: boolean }[]>(
    '/api/v1/identity/me/branches',
  );
  return (branches.find((b) => b.isActive) ?? branches[0]).id;
}

test.describe.serial('Diagnosis categories and diagnoses', () => {
  const top = `T${tag}`;
  const mid = `M${tag}`;
  const leaf = `L${tag}`;
  const dx = `D${tag}`;
  let diagnosisId = '';

  test('the supervisor builds a three-level tree; a fourth level is not offered', async ({
    page,
  }) => {
    await signIn(page, AHMED);
    await page.goto('/diagnosis/categories');
    await page.getByRole('button', { name: 'Add category' }).first().click();
    await fillCategory(page, top, `Top ${tag}`);

    await rowMenu(page, top, 'Add sub-category');
    await fillCategory(page, mid, `Middle ${tag}`);
    await rowMenu(page, mid, 'Add sub-category');
    await fillCategory(page, leaf, `Leaf ${tag}`);

    await expect(row(page, leaf)).toContainText('Level 3');
    await row(page, leaf).getByRole('button', { name: 'Actions' }).click();
    await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Add sub-category' })).toHaveCount(0);
    await page.keyboard.press('Escape');

    // The move dialog does not offer the category's own sub-tree.
    await rowMenu(page, top, 'Move…');
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('radio', { name: new RegExp(mid) })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expectNoViolations(page, 'category tree');
  });

  test('a diagnosis with three classifications is saved as Draft, then activated', async ({
    page,
  }) => {
    await signIn(page, AHMED);
    await page.goto('/diagnosis/diagnoses/new');
    await page.locator('#dx-code').fill(dx);
    await page.locator('#dx-category').click();
    await page.getByRole('option', { name: new RegExp(`${leaf}`) }).click();
    await page.locator('#dx-nameAr').fill(`تشخيص ${tag}`);
    await page.locator('#dx-nameEn').fill(`Diagnosis ${tag}`);
    await page.locator('#dx-abbr').fill(`X${tag}`.slice(0, 20));

    await page.getByRole('tab', { name: /Classifications/ }).click();
    const codes = ['F80.0', 'F80.1', '315.39'];
    for (const [i, c] of codes.entries()) {
      await page.getByRole('button', { name: 'Add classification' }).click();
      const r = page.locator('table.dx tbody tr').nth(i);
      if (i === 2) {
        await r.getByRole('combobox', { name: 'System' }).click();
        await page.getByRole('option', { name: 'DSM-5-TR' }).click();
      }
      await r.getByRole('textbox', { name: 'Standard code' }).fill(c);
      await r.getByRole('textbox', { name: 'Official name' }).fill(`Official ${c}`);
      await r.getByRole('textbox', { name: 'Reference' }).fill('https://icd.who.int/browse10');
    }
    await expectNoViolations(page, 'diagnosis form (classifications)');
    await page.getByRole('button', { name: 'Save as draft' }).click();
    await expect(page.getByText('Saved.')).toBeVisible();
    await expect(page).toHaveURL(/\/diagnosis\/diagnoses\/[0-9a-f-]{36}$/);
    diagnosisId = page.url().split('/').pop()!;
    await expect(page.locator('app-dx-status').first()).toHaveText('Draft');
    await page.getByRole('tab', { name: /Classifications/ }).click();
    await expect(
      page.locator('table.dx tbody tr td.mono').filter({ hasText: /^CLS-/ }),
    ).toHaveCount(3);

    await page.getByRole('button', { name: 'Activate' }).click();
    await expect(page.getByText('The diagnosis is active.')).toBeVisible();
    await expect(page.locator('app-dx-status').first()).toHaveText('Active');

    await page.goto(`/diagnosis/diagnoses?search=${dx}`);
    await expect(page.getByRole('link', { name: `Diagnosis ${tag}` })).toBeVisible();
    await expectNoViolations(page, 'diagnoses list');
  });

  test('a teacher is linked to the diagnosis, and deletes in use show what to remove first', async ({
    page,
    request,
  }) => {
    const api = await ApiAs.signIn(request, AHMED);
    const branch = await branchId(api);
    const grades = await api.get<{ id: string }[]>(`${EDU}/grades/lookup?limit=1`);
    const subjects = await api.get<{ id: string }[]>(`${EDU}/subjects/lookup?limit=1`);
    const teacher = await api.post<{ userId: string }>(`${EDU}/branches/${branch}/teachers`, {
      person: { fullName: `معلم ${tag}`, email: `dx-${run}@demo.masara.local` },
      specialization: {
        subjectIds: subjects.map((s) => s.id),
        gradeIds: grades.map((g) => g.id),
        specializationIds: [],
        diagnosisIds: [diagnosisId],
      },
      sendInvitation: false,
    });

    await signIn(page, AHMED);
    await page.goto(`/education/teachers/${teacher.userId}`);
    await expect(page.getByText(`Diagnosis ${tag}`)).toBeVisible();

    await page.goto(`/diagnosis/diagnoses/${diagnosisId}`);
    await page.getByRole('tab', { name: 'Usage' }).click();
    await expect(page.getByText('Teachers')).toBeVisible();
    await page.getByRole('button', { name: 'Remove' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByRole('heading', { name: 'Cannot delete yet' })).toBeVisible();
    await page.getByRole('button', { name: 'OK' }).click();

    await page.goto('/diagnosis/categories');
    await page.getByRole('button', { name: 'Expand all' }).click();
    await rowMenu(page, mid, 'Remove');
    await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
    const inUse = page.getByRole('dialog');
    await expect(inUse.getByRole('heading', { name: 'Cannot delete yet' })).toBeVisible();
    await expect(inUse).toContainText('Sub-categories');
    await expectNoViolations(page, 'in-use dialog');
  });

  test('a teacher reads the screens without edit buttons', async ({ page, request }) => {
    const api = await ApiAs.signIn(request, AHMED);
    const branch = await branchId(api);
    const grades = await api.get<{ id: string }[]>(`${EDU}/grades/lookup?limit=1`);
    const subjects = await api.get<{ id: string }[]>(`${EDU}/subjects/lookup?limit=1`);
    const email = `dx-reader-${run}@demo.masara.local`;
    const created = await api.post<{ temporaryPassword: string }>(
      `${EDU}/branches/${branch}/teachers`,
      {
        person: { fullName: `قارئ ${tag}`, email },
        specialization: {
          subjectIds: subjects.map((s) => s.id),
          gradeIds: grades.map((g) => g.id),
          specializationIds: [],
          diagnosisIds: [],
        },
        sendInvitation: false,
      },
    );
    const fresh = 'Fresh#2026-pass';
    const first = await ApiAs.signIn(request, email, created.temporaryPassword);
    await first.send('post', '/api/v1/identity/auth/change-password', {
      currentPassword: created.temporaryPassword,
      newPassword: fresh,
    });

    await signIn(page, email, fresh);
    await page.goto('/diagnosis/categories');
    await expect(page.getByRole('heading', { name: 'Diagnosis categories' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add category' })).toHaveCount(0);
    await page.goto(`/diagnosis/diagnoses/${diagnosisId}`);
    await expect(page.locator('#dx-nameEn')).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Activate' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Deactivate' })).toHaveCount(0);
  });
});

test.describe('Diagnosis screens in Arabic', () => {
  test.use({ language: 'ar' });

  test('the tree, the list and the form pass axe', async ({ page }) => {
    await signIn(page, AHMED);
    for (const path of [
      '/diagnosis/categories',
      '/diagnosis/diagnoses',
      '/diagnosis/diagnoses/new',
    ]) {
      await page.goto(path);
      await page.locator('main h1').first().waitFor();
      await page.waitForTimeout(300);
      await expectNoViolations(page, `${path} (ar)`);
    }
    await page.goto('/diagnosis/diagnoses');
    await page.getByRole('row').nth(1).getByRole('link').first().click();
    await expect(page.locator('main h1')).toBeVisible();
    await page.waitForTimeout(300);
    await expectNoViolations(page, 'diagnosis form (ar)');
  });
});
