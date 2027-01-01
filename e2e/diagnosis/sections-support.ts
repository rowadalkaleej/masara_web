import { Page } from '@playwright/test';
import { ApiAs, code, expect, openedDialog, run } from '../support';

/** What the specs of the diagnosis sections and of their approval start from. */

/**
 * A discipline with a skill area, a rating item, a quantity item and a tool, linked to a diagnosis of the student. The
 * items and the tool are in the standard set: the items are on the section from the start.
 */
export async function discipline(head: ApiAs, studentId: string, prefix: string) {
  const make = async (segment: string, key: string, rest: object = {}) => {
    const nameEn = `${key} ${prefix} ${run}`;
    const { id } = await head.post<{ id: string }>(`/api/v1/catalog/${segment}`, {
      code: code(`${prefix}${key.slice(0, 2).toUpperCase()}`),
      nameAr: `${prefix} ${key} ${run}`,
      nameEn,
      ...rest,
    });
    return { id, nameEn };
  };
  const picked = await make('disciplines', 'Discipline');
  const domains = await head.get<{ id: string; code: string }[]>('/api/v1/catalog/domains/lookup');
  const { id: area } = await make('skill-areas', 'Area', {
    parentId: domains.find((d) => d.code !== 'ACD')!.id,
  });
  const item = async (key: string, attributes: object) => {
    const made = await make('skill-items', key, {
      parentId: area,
      attributes: { discipline: picked.id, ...attributes },
    });
    await inStandardSet(head, made.id);
    return made;
  };
  const rating = await item('Rating', { type: 'Rating' });
  const quantity = await item('Quantity', {
    type: 'Quantity',
    unit: { ar: 'دقائق', en: 'minutes' },
    target: 15,
    direction: 'HigherIsBetter',
  });
  const tool = await make('tools', 'Tool', { attributes: { discipline: picked.id } });
  await inStandardSet(head, tool.id);
  const category = await make('medical-categories', 'Category', {
    links: { disciplines: [picked.id] },
  });
  const { id: diagnosisId } = await make('medical-diagnoses', 'Medical', { parentId: category.id });
  await head.post(`/api/v1/diagnosis/students/${studentId}/medical-diagnoses`, { diagnosisId });
  return { picked, area, rating, quantity, tool, category };
}

/** Offered to every student, and on every section of its discipline. */
export async function inStandardSet(head: ApiAs, id: string): Promise<void> {
  await head.send('put', `/api/v1/catalog/standard-set/${id}`, null);
}

/** Mohamed refers the student, and the Head Supervisor accepts: that starts the educational diagnosis. */
export async function startDiagnosis(supervisor: Page, specialist: Page, studentId: string) {
  await specialist.goto(`/students/${studentId}`);
  await specialist.getByRole('button', { name: 'Refer', exact: true }).click();
  const dialog = await openedDialog(specialist);
  await dialog.locator('#referral-report').fill(`Observed in class ${run}`);
  await dialog.getByRole('button', { name: 'Send referral' }).click();
  await expect(specialist).toHaveURL(/\/diagnosis\/referrals\/[^/]+$/);

  await supervisor.goto(new URL(specialist.url()).pathname);
  await supervisor.getByRole('button', { name: 'Accept', exact: true }).click();
  await supervisor.getByRole('dialog').getByRole('button', { name: 'Accept', exact: true }).click();
  await supervisor.getByRole('link', { name: 'Open the educational diagnosis' }).click();
  await expect(supervisor.locator('app-sections-card')).toBeVisible();
}

/** The row of a skill item on a section's page. */
export const item = (page: Page, name: string) =>
  page.locator('app-section-item-row').filter({ hasText: name });
