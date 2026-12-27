import { Page } from '@playwright/test';
import { item } from '../diagnosis/sections-support';
import { ApiAs, choose, code, expect } from '../support';

/** What the specs of the IEP start from: catalog entries, an approved diagnosis and the Draft that comes of it. */

export const RANGES = '/api/v1/catalog/age-ranges';
export const TEMPLATES = '/api/v1/catalog/iep-templates';

/** Active ranges never overlap, so those of an earlier run make room. Its templates go too. */
export async function deactivate(api: ApiAs, segment: string, prefix: string) {
  const { items } = await api.get<{ items: { id: string }[] }>(
    `${segment}?status=active&search=${prefix}&page=1&pageSize=100`,
  );
  for (const { id } of items) await api.send('post', `${segment}/${id}/deactivate`, null);
}

/** Makes a catalog entry of this run. */
export async function make(api: ApiAs, segment: string, prefix: string, rest: object) {
  const entry = code(prefix);
  const nameEn = `N ${entry}`;
  const { id } = await api.post<{ id: string }>(segment, {
    code: entry,
    nameAr: `ع ${entry}`,
    nameEn,
    ...rest,
  });
  return { id, nameEn };
}

/** Makes a catalog entry of this run that is offered to students with a diagnosis of this category. */
export async function makeLinked(
  api: ApiAs,
  segment: string,
  prefix: string,
  categoryId: string,
  attributes: object,
) {
  const made = await make(api, segment, prefix, { attributes });
  const link = `/api/v1/catalog/medical-categories/${categoryId}/links/${made.id}`;
  await api.send('put', link, null);
  return made;
}

/** Mohamed fills and signs the only section, and the Supervisor approves the diagnosis as Eligible. */
export async function approveEligible(
  supervisor: Page,
  specialist: Page,
  names: { discipline: string; item: string; category: string },
) {
  const diagnosisPath = new URL(supervisor.url()).pathname;
  await supervisor.getByRole('button', { name: 'Pick a section' }).click();
  let dialog = supervisor.getByRole('dialog');
  await choose(dialog.locator('#section-discipline'), names.discipline);
  await dialog.locator('#section-staff-search').fill('Mohamed');
  await dialog.getByRole('button', { name: /Mohamed/ }).click();
  const section = supervisor.locator('app-sections-card .section');
  await expect(section).toHaveCount(1);
  await specialist.goto((await section.getByRole('link').getAttribute('href'))!);

  await item(specialist, names.item).getByRole('radio', { name: '4', exact: true }).check();
  await specialist.getByRole('button', { name: 'Sign', exact: true }).click();
  dialog = specialist.getByRole('dialog');
  const weak = dialog.locator('.weak-point');
  await expect(weak).toHaveCount(1);
  await weak.getByRole('radio', { name: 'Add to IEP' }).check();
  await weak.getByLabel('Priority').fill('1');
  await dialog.getByRole('button', { name: 'Sign', exact: true }).click();
  await expect(specialist.getByText('Signed by')).toBeVisible();

  await supervisor.goto(`${diagnosisPath}/review`);
  await supervisor.locator('#approval-category').fill(names.category);
  await supervisor.getByRole('option', { name: names.category }).click();
  await supervisor.getByRole('radio', { name: 'Eligible', exact: true }).check();
  await supervisor.getByRole('button', { name: 'Approve the educational diagnosis' }).click();
  await supervisor
    .getByRole('dialog')
    .getByRole('button', { name: 'Approve the educational diagnosis' })
    .click();
  await expect(supervisor.locator('app-educational-state')).toHaveText('Approved');
}

/** The id of the student's Draft, which the system makes a moment after the approval. */
export async function draftOf(api: ApiAs, studentId: string): Promise<string> {
  let ieps: { id: string }[] = [];
  await expect
    .poll(
      async () => {
        ieps = await api.get<{ id: string }[]>(`/api/v1/iep/students/${studentId}/ieps`);
        return ieps.length;
      },
      { timeout: 60_000 },
    )
    .toBe(1);
  return ieps[0].id;
}
