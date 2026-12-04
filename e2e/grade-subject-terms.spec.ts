import { AHMED, ApiAs, expect, run, signIn, test } from './support';

const API = '/api/v1/education';

/**
 * Grade subjects by term (masara_docs plans/grade-subject-terms): a subject removed from a grade from the second term
 * on is still part of that grade in the first term.
 */
test('a subject removed from the next term stays in the earlier term', async ({
  page,
  request,
}) => {
  const api = await ApiAs.signIn(request, AHMED);
  const tag = run.toUpperCase();
  // A year of its own far in the future, so repeated runs against one database never overlap.
  const y = 2100 + (Date.now() % 800);
  const year = await api.post<{ id: string }>(`${API}/academic-years`, {
    nameAr: `عام الفصول ${tag}`,
    nameEn: `Terms year ${tag}`,
    startDate: `${y}-01-01`,
    endDate: `${y}-12-31`,
  });
  const term = (name: string, start: string, end: string) =>
    api.post<{ id: string }>(`${API}/academic-years/${year.id}/terms`, {
      nameAr: name,
      nameEn: name,
      startDate: start,
      endDate: end,
    });
  const t1 = await term(`First ${tag}`, `${y}-01-01`, `${y}-05-31`);
  await term(`Second ${tag}`, `${y}-06-01`, `${y}-12-31`);
  const stage = await api.post<{ id: string }>(`${API}/stages`, {
    code: `S-${tag}`,
    nameAr: `مرحلة ${tag}`,
    nameEn: `Stage ${tag}`,
  });
  const grade = await api.post<{ id: string }>(`${API}/grades`, {
    code: `G-${tag}`,
    nameAr: `صف ${tag}`,
    nameEn: `Grade ${tag}`,
    parentId: stage.id,
  });
  const art = await api.post<{ id: string }>(`${API}/subjects`, {
    code: `ART-${tag}`,
    nameAr: `فنية ${tag}`,
    nameEn: `Art ${tag}`,
  });
  await api.send('put', `${API}/grade-subjects/grades/${grade.id}?termId=${t1.id}`, [
    { subjectId: art.id, requirement: 'Mandatory' },
  ]);

  await signIn(page, AHMED);
  await page.goto('/education/grade-subjects');
  const chooseTerm = async (name: string) => {
    await page.getByTestId('gs-term').click();
    await page.getByRole('option', { name: new RegExp(name) }).click();
  };
  const cell = page.locator(`[data-cell="G-${tag}:ART-${tag}"]`);

  // From the second term: Mandatory → Elective → none, then save.
  await chooseTerm(`Second ${tag}`);
  await expect(cell).toHaveAccessibleName(/Mandatory/);
  await cell.click();
  await cell.click();
  await expect(cell).toHaveAccessibleName(/None/);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('dialog')).toContainText(`Second ${tag}`);
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Grade subjects saved.')).toBeVisible();
  await expect(cell).toHaveAccessibleName(/None.*until before Second/);

  // The first term still has it.
  await chooseTerm(`First ${tag}`);
  await expect(cell).toHaveAccessibleName(/Mandatory/);

  // By subject shows only the chosen subject's column.
  await page.getByRole('radio', { name: 'By subject' }).click();
  await page.getByTestId('gs-subject').click();
  await page.getByRole('option', { name: new RegExp(`ART-${tag}`) }).click();
  await expect(page.locator('table.matrix thead th')).toHaveCount(2);
  await expect(cell).toHaveAccessibleName(/Mandatory/);
});
