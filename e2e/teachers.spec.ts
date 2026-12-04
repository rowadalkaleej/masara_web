import AxeBuilder from '@axe-core/playwright';
import { Page } from '@playwright/test';
import { AHMED, ApiAs, expect, run, signIn, test } from './support';

const API = '/api/v1/education';

async function expectNoViolations(page: Page, where: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const found = results.violations.map(
    (v) => `${where}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(' ')}`,
  );
  expect(found, found.join('\n')).toEqual([]);
}

/** A year of its own with one term, Grade + Math offered in Ahmed's first branch and one group of that grade. */
async function teachingWorld(api: ApiAs) {
  const tag = run.toUpperCase();
  const branches = await api.get<{ id: string; isActive: boolean }[]>(
    '/api/v1/identity/me/branches',
  );
  const branchId = (branches.find((b) => b.isActive) ?? branches[0]).id;
  const y = 2100 + (Date.now() % 800);
  const year = await api.post<{ id: string }>(`${API}/academic-years`, {
    nameAr: `عام التدريس ${tag}`,
    nameEn: `Teaching year ${tag}`,
    startDate: `${y}-01-01`,
    endDate: `${y}-12-31`,
  });
  const term = await api.post<{ id: string }>(`${API}/academic-years/${year.id}/terms`, {
    nameAr: `الفصل ${tag}`,
    nameEn: `Term ${tag}`,
    startDate: `${y}-01-01`,
    endDate: `${y}-12-31`,
  });
  const stage = await api.post<{ id: string }>(`${API}/stages`, {
    code: `TS-${tag}`,
    nameAr: `مرحلة التدريس ${tag}`,
    nameEn: `Teaching stage ${tag}`,
  });
  const grade = await api.post<{ id: string }>(`${API}/grades`, {
    code: `TG-${tag}`,
    nameAr: `صف التدريس ${tag}`,
    nameEn: `Grade ${tag}`,
    parentId: stage.id,
  });
  const math = await api.post<{ id: string }>(`${API}/subjects`, {
    code: `TM-${tag}`,
    nameAr: `رياضيات التدريس ${tag}`,
    nameEn: `Math ${tag}`,
  });
  await api.send('put', `${API}/grade-subjects/grades/${grade.id}?termId=${term.id}`, [
    { subjectId: math.id, requirement: 'Mandatory' },
  ]);
  await api.send('put', `${API}/branches/${branchId}/offerings`, {
    kind: 'Grade',
    definitionId: grade.id,
  });
  await api.post(`${API}/branches/${branchId}/groups`, {
    academicYearId: year.id,
    code: `TA-${tag}`,
    nameAr: `مجموعة ${tag}`,
    nameEn: `Group ${tag}`,
    gradeId: grade.id,
    capacity: 10,
  });
  return { tag, branchId, year, term, grade, math };
}

// Teachers plan T-AC-02/04/08 through the screens: create a teacher in one form, then assign her as the lead
// teacher of an unassigned slot.
test('a teacher is created with her specialization and assigned to an unassigned slot', async ({
  page,
  request,
}) => {
  const api = await ApiAs.signIn(request, AHMED);
  const w = await teachingWorld(api);
  const email = `teacher-${run}@demo.masara.local`;

  await signIn(page, AHMED);
  await page.goto('/education/teachers/new');
  await page.locator('#fullName').fill(`نورة ${w.tag}`);
  await page.locator('#email').fill(email);
  await page.getByRole('checkbox', { name: /invitation/ }).uncheck();
  await page.locator('#profile-fullNameEn').fill(`Noura ${w.tag}`);
  await page.locator('#profile-employeeCode').fill(`T-${w.tag}`);
  const pick = async (id: string, option: string) => {
    await page.locator(`#${id}`).fill(option);
    await page
      .getByRole('option', { name: new RegExp(option) })
      .first()
      .click();
  };
  await pick('spec-subjects', `Math ${w.tag}`);
  await pick('spec-grades', `Grade ${w.tag}`);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Teacher created')).toBeVisible();
  await expect(page.locator('.password')).not.toBeEmpty();
  await page.getByRole('link', { name: 'Open teacher' }).click();
  await expect(page.getByRole('heading', { name: `Noura ${w.tag}` })).toBeVisible();
  await expect(page.getByText(`Math ${w.tag}`)).toBeVisible();
  await expectNoViolations(page, 'teacher details');

  // Coverage of the year's term: the Math slot of the group has no lead yet.
  await page.goto('/education/assignments');
  await page.getByTestId('ta-year').click();
  await page.getByRole('option', { name: `Teaching year ${w.tag}` }).click();
  const row = page.getByRole('row', { name: new RegExp(`Math ${w.tag}`) });
  await expect(row.getByText('Unassigned')).toBeVisible();
  await expectNoViolations(page, 'teaching assignments');
  await row.getByRole('button', { name: 'Assign a teacher' }).click();
  await page.locator('#a-teacher').click();
  await page.getByRole('option', { name: new RegExp(`Noura ${w.tag}`) }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Assignment saved.')).toBeVisible();
  await expect(row.getByRole('button', { name: `Noura ${w.tag}` })).toBeVisible();
  await expect(row.getByText('Unassigned')).toHaveCount(0);

  // The teachers list shows her with one running assignment.
  await page.goto('/education/teachers');
  await page.getByRole('textbox', { name: 'Search' }).fill(`T-${w.tag}`);
  await expect(page.getByRole('row', { name: new RegExp(`Noura ${w.tag}`) })).toContainText('1');
  await expectNoViolations(page, 'teachers list');
});

for (const language of ['en', 'ar'] as const) {
  test.describe(`teaching screens (${language})`, () => {
    test.use({ language });

    test('teaching screens have no WCAG A/AA violations', async ({ page }) => {
      await signIn(page, AHMED);
      for (const path of [
        '/education/teachers',
        '/education/teachers/new',
        '/education/assignments',
        '/education/my-teaching',
      ]) {
        await page.goto(path);
        await page.locator('main h1').first().waitFor();
        await expectNoViolations(page, path);
      }
    });
  });
}
