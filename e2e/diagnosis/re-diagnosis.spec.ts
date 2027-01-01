import { Page } from '@playwright/test';
import {
  AHMED,
  ApiAs,
  MOHAMED,
  applicant,
  asHeadSupervisor,
  choose,
  code,
  expect,
  expectNoViolations,
  fillDate,
  newSession,
  openedDialog,
  run,
  searchIn,
  signIn,
  switchBranch,
  test,
} from '../support';
import { discipline, item, startDiagnosis } from './sections-support';

/**
 * Re-diagnosis and late reports (masara_docs#77). A new Head Supervisor, who may act for a student of any branch,
 * approves a first diagnosis and starts the next one. Mohamed, a Specialist in Riyadh, fills the section. Ahmed, the
 * Organization Administrator, registers the student. Every name and number here is made up.
 */

/** A checklist with one yes or no item for a student of any age. */
async function checklist(head: ApiAs, disciplineId: string, skillArea: string) {
  const nameEn = `Checklist RD ${run}`;
  const points = `Points RD ${run}`;
  const { id } = await head.post<{ id: string }>('/api/v1/catalog/checklists', {
    code: code('CLRD'),
    nameAr: nameEn,
    nameEn,
    attributes: {
      discipline: disciplineId,
      masteryRule: { percent: 80, sessions: 3, consecutive: true },
    },
    items: [
      {
        id: null,
        section: { ar: 'Listening', en: 'Listening' },
        name: { ar: points, en: points },
        type: 'YesNo',
        unit: null,
        target: null,
        direction: null,
        ageFromMonths: null,
        ageToMonths: null,
        skillArea,
        goal: null,
        subject: null,
        strategy: null,
        homeActivity: null,
      },
    ],
  });
  return { id, nameEn, points };
}

/** Picks the section of a discipline and gives it to Mohamed, who joins the care team. Answers with its address. */
async function pickForMohamed(page: Page, disciplineName: string) {
  await page.getByRole('button', { name: 'Pick a section' }).click();
  const dialog = await openedDialog(page);
  await choose(dialog.locator('#section-discipline'), disciplineName);
  await dialog.locator('#section-staff-search').fill('Mohamed');
  await dialog.getByRole('button', { name: /Mohamed/ }).click();
  const row = page.locator('app-sections-card .section');
  await expect(row).toHaveCount(1);
  return (await row.getByRole('link').getAttribute('href'))!;
}

/** Signs the open section. Its only weak point goes to the IEP. */
async function sign(page: Page) {
  await page.getByRole('button', { name: 'Sign', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const weak = dialog.locator('.weak-point');
  await expect(weak).toHaveCount(1);
  await weak.getByRole('radio', { name: 'Add to IEP' }).check();
  await weak.getByLabel('Priority').fill('1');
  await dialog.getByRole('button', { name: 'Sign', exact: true }).click();
  await expect(page.getByText('Signed by')).toBeVisible();
}

test('a re-diagnosis copies the last approved one, and each item shows its earlier result', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'ReDiagnosis');
  const head = await asHeadSupervisor(page, request, 're-diagnosis');
  const { picked, area, rating, category } = await discipline(head, studentId, 'RD');
  const tool = await checklist(head, picked.id, area);
  const theirs = await newSession(browser);
  await signIn(theirs, MOHAMED);
  await switchBranch(theirs, /Riyadh Branch/);
  await startDiagnosis(page, theirs, studentId);
  const firstPath = new URL(page.url()).pathname;
  const studentPath = `/diagnosis/students/${studentId}`;
  const card = page.locator('app-re-diagnosis-card');

  // Nothing to copy before a diagnosis is approved.
  await page.goto(studentPath);
  await expect(page.locator('app-educational-diagnoses-card')).toContainText('First diagnosis');
  await expect(card).toHaveCount(0);

  await page.goto(firstPath);
  const firstSection = await pickForMohamed(page, picked.nameEn);
  await theirs.goto(firstSection);
  await theirs.getByRole('button', { name: 'Add a checklist' }).click();
  await theirs
    .getByRole('dialog')
    .getByRole('button', { name: `Add ${tool.nameEn}` })
    .click();
  await item(theirs, rating.nameEn).getByRole('radio', { name: '4', exact: true }).check();
  await item(theirs, tool.points).getByRole('radio', { name: 'Yes', exact: true }).check();
  await sign(theirs);

  await page.goto(firstPath);
  await page.getByRole('link', { name: 'Review and approve' }).click();
  await searchIn(page.locator('#approval-category'), category.nameEn);
  await page.getByRole('option', { name: category.nameEn }).click();
  await page.getByRole('radio', { name: 'Eligible', exact: true }).check();
  await page.getByRole('button', { name: 'Approve the educational diagnosis' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Approve the educational diagnosis' })
    .click();
  await expect(page.locator('app-educational-state')).toHaveText('Approved');

  // The checklist was used, so a change makes a new version of it.
  await page.goto(`/catalog/checklists/${tool.id}/edit`);
  await page.locator('#attr-masteryRule-percent').fill('90');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Versions (2)' })).toBeVisible();

  // The day to be reminded is set, changed and cleared. Nothing starts by itself.
  await page.goto(studentPath);
  await expect(card).toContainText('No due date is set');
  await card.getByRole('button', { name: 'Set a due date' }).click();
  await fillDate(card.getByLabel('Due date of the re-diagnosis'), '2090-05-06');
  await expectNoViolations(page, 'due date form', 'app-re-diagnosis-card');
  await card.getByRole('button', { name: 'Save' }).click();
  await expect(card).toContainText('06/05/2090');
  await card.getByRole('button', { name: 'Change the due date' }).click();
  await fillDate(card.getByLabel('Due date of the re-diagnosis'), '2090-06-07');
  await card.getByRole('button', { name: 'Save' }).click();
  await expect(card).toContainText('07/06/2090');

  // A care team member reads the date, and neither changes it nor starts a re-diagnosis.
  await theirs.goto(studentPath);
  await expect(theirs.locator('app-re-diagnosis-card')).toContainText('07/06/2090');
  await expect(theirs.locator('app-re-diagnosis-card').getByRole('button')).toHaveCount(0);

  await card.getByRole('button', { name: 'Clear the due date' }).click();
  await expect(card).toContainText('No due date is set');

  // The version of last time is chosen, unless the Supervisor takes the new one.
  await card.getByRole('button', { name: 'Start a re-diagnosis' }).click();
  const dialog = page.getByRole('dialog');
  const versions = dialog.getByRole('radiogroup', { name: tool.nameEn });
  await expect(versions.getByRole('radio', { name: 'Version 1, as last time' })).toBeChecked();
  await expect(versions.getByRole('radio', { name: 'Version 2, the new one' })).not.toBeChecked();
  await expect(dialog.locator(`a[href="${firstPath}"]`)).toBeVisible();
  await expectNoViolations(page, 'start a re-diagnosis', 'app-start-re-diagnosis-dialog');
  await dialog.getByRole('button', { name: 'Start the re-diagnosis' }).click();
  await expect(page).toHaveURL(/\/diagnosis\/educational-diagnoses\/[^/]+$/);
  await expect(page).not.toHaveURL(firstPath);
  await expect(page.locator('app-educational-state')).toHaveText('In progress');
  const content = page.locator('app-educational-diagnosis-page');
  await expect(content).toContainText('Re-diagnosis');
  await expect(content.locator(`a[href="${firstPath}"]`)).toBeVisible();
  const row = page.locator('app-sections-card .section');
  await expect(row).toContainText('Mohamed');
  await expect(row).toContainText('0 / 3');
  await expectNoViolations(page, 're-diagnosis');
  const againPath = (await row.getByRole('link').getAttribute('href'))!;

  // Then and now, side by side. The earlier result fills nothing in, and a screen reader hears it with the field.
  await theirs.goto(againPath);
  await expect(theirs.locator('.checklist').getByRole('heading', { level: 3 })).toContainText(
    'Version 1',
  );
  const rated = item(theirs, rating.nameEn);
  await expect(rated.locator('.earlier')).toContainText('Earlier result');
  await expect(rated.locator('.earlier')).toContainText('Was a weak point');
  await expect(rated.getByRole('radiogroup')).toHaveAccessibleDescription(/Earlier result.*: 4/);
  await expect(rated.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(item(theirs, tool.points).locator('.earlier')).toContainText('Yes');
  await rated.getByRole('radio', { name: '9', exact: true }).check();
  await expectNoViolations(theirs, 'section of a re-diagnosis');
  await theirs.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(theirs.getByText('Saved.')).toBeVisible();
  await expect(rated.locator('.earlier')).toHaveText(/: 4/);

  // The first diagnosis stays as it was, and the list says which is which.
  await page.goto(studentPath);
  await expect(card.getByRole('button', { name: 'Start a re-diagnosis' })).toHaveCount(0);
  const list = page.locator('app-educational-diagnoses-card li');
  await expect(list).toHaveCount(2);
  await expect(list.nth(0)).toContainText('Re-diagnosis');
  await expect(list.nth(0)).toContainText('In progress');
  await expect(list.nth(1)).toContainText('First diagnosis');
  await expect(list.nth(1)).toContainText('Latest approved');
  await expectNoViolations(page, 'diagnosis page with a re-diagnosis');
  await list.nth(1).getByRole('link').click();
  await expect(page).toHaveURL(firstPath);
  await expect(page.locator('app-educational-state')).toHaveText('Approved');
  // Only what the guardian sees can still be changed.
  await expect(
    content.getByRole('button').filter({ hasNotText: 'Hide from the guardian' }),
  ).toHaveCount(0);
  await theirs.goto(firstSection);
  await expect(item(theirs, rating.nameEn).locator('.answer')).toContainText('4');
  await expect(theirs.locator('app-section-page form')).toHaveCount(0);
  await theirs.context().close();
});

test('a Supervisor chooses what to add for a late medical diagnosis, and returns a signed section first', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(180_000);
  const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'Late');
  const head = await asHeadSupervisor(page, request, 'late-report');
  const { picked, area, rating } = await discipline(head, studentId, 'LA');
  const theirs = await newSession(browser);
  await signIn(theirs, MOHAMED);
  await switchBranch(theirs, /Riyadh Branch/);
  await startDiagnosis(page, theirs, studentId);
  const diagnosisPath = new URL(page.url()).pathname;
  const sectionPath = await pickForMohamed(page, picked.nameEn);
  const linked = page.locator('app-newly-linked-card');
  await expect(linked).toHaveCount(0);
  await theirs.goto(sectionPath);
  await item(theirs, rating.nameEn).getByRole('radio', { name: '4', exact: true }).check();
  await sign(theirs);

  // The late one links to a skill item of the signed section, and to a discipline that has none.
  const make = async (segment: string, key: string, rest: object = {}) => {
    const nameEn = `${key} LB ${run}`;
    const { id } = await head.post<{ id: string }>(`/api/v1/catalog/${segment}`, {
      code: code(`LB${key.slice(0, 2).toUpperCase()}`),
      nameAr: nameEn,
      nameEn,
      ...rest,
    });
    return { id, nameEn };
  };
  const other = await make('disciplines', 'Discipline');
  const late = await make('skill-items', 'Late', {
    parentId: area,
    attributes: { discipline: picked.id, type: 'Rating' },
  });
  const { id: parentId } = await make('medical-categories', 'Category', {
    links: { disciplines: [other.id], skillItems: [late.id] },
  });
  const medical = await make('medical-diagnoses', 'Medical', { parentId });
  await head.post(`/api/v1/diagnosis/students/${studentId}/medical-diagnoses`, {
    diagnosisId: medical.id,
  });

  await page.goto(diagnosisPath);
  await expect(linked).toContainText(medical.nameEn);
  await expect(linked).toContainText(late.nameEn);
  await expect(linked).toContainText('This section is signed. Open it and return it first');
  await expect(linked.getByRole('checkbox')).toHaveCount(0);
  await expectNoViolations(page, 'late medical diagnosis with a signed section');
  // Who fills the sections does not choose what is added.
  await theirs.goto(diagnosisPath);
  await expect(theirs.locator('app-sections-card .section')).toHaveCount(1);
  await expect(theirs.locator('app-newly-linked-card')).toHaveCount(0);
  await theirs.context().close();

  await linked.locator(`a[href="${sectionPath}"]`).click();
  await page.getByRole('button', { name: 'Return', exact: true }).click();
  const dialog = await openedDialog(page);
  await dialog.locator('#reason').fill('A later report');
  await dialog.getByRole('button', { name: 'Return', exact: true }).click();
  await expect(page.locator('.returned')).toContainText('A later report');

  // Nothing is added by itself: the item is offered, and not chosen.
  await page.goto(diagnosisPath);
  const box = linked.getByRole('checkbox', { name: late.nameEn });
  await expect(box).not.toBeChecked();
  const sections = page.locator('app-sections-card .section');
  await expect(sections.filter({ hasText: picked.nameEn })).toContainText('1 / 2');
  await box.check();
  await expectNoViolations(page, 'late medical diagnosis with an item chosen');
  await linked.getByRole('button', { name: 'Add the chosen items' }).click();
  await expect(sections.filter({ hasText: picked.nameEn })).toContainText('1 / 3');

  await linked.getByRole('button', { name: `Add a section ${other.nameEn}` }).click();
  await expect(dialog.locator('#section-discipline')).toContainText(other.nameEn);
  await dialog.getByRole('button', { name: 'Keep it for the Supervisors' }).click();
  await expect(sections).toHaveCount(2);
  await expect(linked).toHaveCount(0);
});
