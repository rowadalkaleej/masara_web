import { Page } from '@playwright/test';
import {
  AHMED,
  ApiAs,
  MOHAMED,
  applicant,
  asHeadSupervisor,
  code,
  expect,
  expectNoViolations,
  newSession,
  run,
  signIn,
  switchBranch,
  test,
} from '../support';

/**
 * Diagnosis sections (masara_docs#72). A new Head Supervisor picks the sections: they may act for a student of any
 * branch. Mohamed, a Specialist in Riyadh, refers the student and fills the section. Ahmed, the Organization
 * Administrator, registers the student. Every name and number here is made up. The checklist is of masara_docs#73,
 * and the weak points with their proposed decisions of masara_docs#74.
 */

/** A discipline with a skill area, a rating item, a quantity item and a tool, linked to a diagnosis of the student. */
async function discipline(head: ApiAs, studentId: string, prefix: string) {
  const make = async (segment: string, key: string, rest: object = {}) => {
    const nameEn = `${key} ${prefix} ${run}`;
    const { id } = await head.post<{ id: string }>(`/api/v1/catalog/${segment}`, {
      code: code(`${prefix}${key.slice(0, 2).toUpperCase()}`),
      nameAr: `${prefix} ${run}`,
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
  const item = (key: string, attributes: object) =>
    make('skill-items', key, {
      parentId: area,
      attributes: { discipline: picked.id, ...attributes },
    });
  const rating = await item('Rating', { type: 'Rating' });
  const quantity = await item('Quantity', {
    type: 'Quantity',
    unit: { ar: 'دقائق', en: 'minutes' },
    target: 15,
    direction: 'HigherIsBetter',
  });
  const tool = await make('tools', 'Tool', { attributes: { discipline: picked.id } });
  const { id: parentId } = await make('medical-categories', 'Category', {
    links: { disciplines: [picked.id] },
  });
  const { id: diagnosisId } = await make('medical-diagnoses', 'Medical', { parentId });
  await head.post(`/api/v1/diagnosis/students/${studentId}/medical-diagnoses`, { diagnosisId });
  return { picked, area, rating, quantity, tool };
}

/** A checklist of two sections. The student is 10 years old or more, and its last item is for the age of 20. */
async function checklist(head: ApiAs, disciplineId: string, skillArea: string) {
  const row = (section: string, name: string, months = 12) => ({
    id: null,
    section: { ar: section, en: section },
    name: { ar: `${name} ${run}`, en: `${name} ${run}` },
    type: 'YesNo',
    unit: null,
    target: null,
    direction: null,
    ageFromMonths: months,
    ageToMonths: months + 12,
    skillArea,
    goal: null,
    subject: null,
    strategy: null,
    homeActivity: null,
  });
  const nameEn = `Checklist ${run}`;
  await head.post('/api/v1/catalog/checklists', {
    code: code('CLSE'),
    nameAr: nameEn,
    nameEn,
    attributes: {
      discipline: disciplineId,
      masteryRule: { percent: 80, sessions: 3, consecutive: true },
    },
    items: [
      row('Listening', 'Points'),
      row('Listening', 'Waves'),
      row('Speaking', 'Names'),
      row('Speaking', 'Argues', 240),
    ],
  });
  return nameEn;
}

/** Mohamed refers the student, and the Head Supervisor accepts: that starts the educational diagnosis. */
async function startDiagnosis(supervisor: Page, specialist: Page, studentId: string) {
  await specialist.goto(`/students/${studentId}`);
  await specialist.getByRole('button', { name: 'Refer', exact: true }).click();
  const dialog = specialist.getByRole('dialog');
  await dialog.locator('#referral-report').fill(`Observed in class ${run}`);
  await dialog.getByRole('button', { name: 'Send referral' }).click();
  await expect(specialist).toHaveURL(/\/diagnosis\/referrals\/[^/]+$/);

  await supervisor.goto(new URL(specialist.url()).pathname);
  await supervisor.getByRole('button', { name: 'Accept', exact: true }).click();
  await supervisor.getByRole('dialog').getByRole('button', { name: 'Accept', exact: true }).click();
  await supervisor.getByRole('link', { name: 'Open the educational diagnosis' }).click();
  await expect(supervisor.locator('app-sections-card')).toBeVisible();
}

const item = (page: Page, name: string) =>
  page.locator('app-section-item-row').filter({ hasText: name });

test('a section is picked, filled, signed, returned, and reassigned when its assignee leaves', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(180_000);
  const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'Sections');
  const head = await asHeadSupervisor(page, request, 'sections');
  const { picked, rating, quantity, tool } = await discipline(head, studentId, 'SE');
  const theirs = await newSession(browser);
  await signIn(theirs, MOHAMED);
  await switchBranch(theirs, /Riyadh/);
  await startDiagnosis(page, theirs, studentId);
  const diagnosisPath = new URL(page.url()).pathname;

  // The discipline linked to the student's medical diagnosis is suggested.
  await page.getByRole('button', { name: 'Pick a section' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.locator('#section-discipline').click();
  await page.getByRole('option', { name: `${picked.nameEn} · Suggested` }).click();
  await expect(dialog).toContainText('joins the care team');
  await dialog.locator('#section-staff-search').fill('Mohamed');
  await expectNoViolations(page, 'pick a section', 'app-pick-section-dialog');
  await dialog.getByRole('button', { name: /Mohamed/ }).click();
  const row = page.locator('app-sections-card .section');
  await expect(row).toContainText('0 / 2');
  await expectNoViolations(page, 'educational diagnosis with a section');
  const sectionPath = (await row.getByRole('link').getAttribute('href'))!;

  // The work waits on the home page of the Specialist, and the student is one of theirs.
  await theirs.goto('/home');
  const line = theirs.locator(`app-task-row a[href="${sectionPath}"]`);
  await line.click();
  await expect(theirs).toHaveURL(sectionPath);

  await item(theirs, rating.nameEn).getByRole('radio', { name: '7', exact: true }).check();
  await expect(item(theirs, quantity.nameEn)).toContainText('Higher is better');
  await theirs.getByRole('button', { name: 'Add a tool' }).click();
  await theirs.locator('#tool-0').click();
  await theirs.getByRole('option', { name: tool.nameEn }).click();
  await theirs.locator('#tool-date-0').fill('2026-01-15');
  await theirs.locator('#score-name-0-0').fill('Total');
  await theirs.locator('#score-value-0-0').fill('85');
  await theirs.locator('#section-observations').fill('Watches faces');
  await expectNoViolations(theirs, 'section form');

  // Leaving with unsaved changes asks first.
  await theirs.getByRole('link', { name: 'Open the educational diagnosis' }).click();
  await theirs.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(theirs).toHaveURL(sectionPath);
  await theirs.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(theirs.getByText('Saved.')).toBeVisible();

  await theirs.getByRole('button', { name: 'Sign', exact: true }).click();
  dialog = theirs.getByRole('dialog');
  await expect(dialog).toContainText('Items without an answer: 1 of 2');
  await dialog.getByRole('button', { name: 'Sign', exact: true }).click();
  await expect(theirs.getByText('Signed by')).toBeVisible();
  await expect(theirs.locator('#section-observations')).toHaveCount(0);
  await theirs.goto('/home');
  await expect(theirs.getByRole('heading', { level: 1 })).toContainText('Welcome');
  await expect(theirs.getByRole('heading', { name: 'What needs me' })).toBeVisible();
  await expect(line).toHaveCount(0);

  await page.goto(sectionPath);
  await page.getByRole('button', { name: 'Return', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.locator('#reason').fill('Add the attention time');
  await dialog.getByRole('button', { name: 'Return', exact: true }).click();
  await expect(page.locator('.returned')).toContainText('Add the attention time');

  await theirs.reload();
  await expect(theirs.locator('app-task-row').filter({ has: line })).toContainText(
    'Add the attention time',
  );
  await line.click();
  await expect(theirs.locator('.returned')).toContainText('Add the attention time');

  // Who leaves the care team can no longer fill it: the section waits for someone else.
  await page.goto(`/diagnosis/students/${studentId}`);
  await page
    .locator('app-care-team-card .member', { hasText: 'Mohamed' })
    .getByRole('button', { name: 'Remove' })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove from the care team' }).click();
  await expect(page.locator('app-care-team-card .member', { hasText: 'Mohamed' })).toHaveCount(0);
  await theirs.goto('/home');
  await expect(theirs.getByRole('heading', { name: 'What needs me' })).toBeVisible();
  await expect(line).toHaveCount(0);

  await page.goto('/diagnosis/sections/to-reassign');
  const waiting = page.locator('tr').filter({ has: page.locator(`a[href="${sectionPath}"]`) });
  await expect(waiting).toContainText('Mohamed');
  await expectNoViolations(page, 'sections to reassign');
  await waiting.getByRole('button', { name: 'Give to someone else' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Keep it for the Supervisors' })
    .click();
  await expect(waiting).toHaveCount(0);
  await page.goto(diagnosisPath);
  await expect(row).toContainText('The Supervisors');
  await theirs.context().close();
});

test('a checklist is added to a section, filled with the keyboard, and signed with a decision for each weak point', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(180_000);
  const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'Checklist');
  const head = await asHeadSupervisor(page, request, 'sections-checklist');
  const { picked, area, rating } = await discipline(head, studentId, 'CK');
  const name = await checklist(head, picked.id, area);
  const theirs = await newSession(browser);
  await signIn(theirs, MOHAMED);
  await switchBranch(theirs, /Riyadh/);
  await startDiagnosis(page, theirs, studentId);
  const diagnosisPath = new URL(page.url()).pathname;
  await page.getByRole('button', { name: 'Pick a section' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.locator('#section-discipline').click();
  await page.getByRole('option', { name: picked.nameEn }).click();
  await dialog.locator('#section-staff-search').fill('Mohamed');
  await dialog.getByRole('button', { name: /Mohamed/ }).click();
  const row = page.locator('app-sections-card .section');
  const sectionPath = (await row.getByRole('link').getAttribute('href'))!;
  await theirs.goto(sectionPath);

  // Whoever fills the section adds the checklist. Single items need a permission that Mohamed does not have.
  await expect(theirs.getByRole('button', { name: 'Add items' })).toHaveCount(0);
  await theirs.getByRole('button', { name: 'Add a checklist' }).click();
  dialog = theirs.getByRole('dialog');
  await expect(dialog).toContainText('Number of items: 4');
  await expectNoViolations(theirs, 'add a checklist', 'app-add-checklist-dialog');
  await dialog.getByRole('button', { name: `Add ${name}` }).click();
  const filled = theirs.locator('.checklist');
  await expect(filled.getByRole('heading', { level: 3 })).toContainText('Version 1');
  await expect(filled.getByRole('heading', { level: 4 })).toHaveText(['Listening', 'Speaking']);
  await expect(filled.locator('.percentage')).toHaveText(['Nothing to count', 'Nothing to count']);

  const radio = (of: string, answer: string) =>
    item(theirs, `${of} ${run}`).getByRole('radio', { name: answer, exact: true });
  await radio('Points', 'Yes').focus();
  await theirs.keyboard.press('1');
  await expect(radio('Points', 'Yes')).toBeChecked();
  await expect(radio('Waves', 'Yes')).toBeFocused();
  await theirs.keyboard.press('3');
  const waves = item(theirs, `Waves ${run}`);
  await expect(waves).toContainText('Write in the note why the item was not assessed.');
  await expect(waves.getByRole('textbox')).toBeFocused();
  await theirs.keyboard.type('Was ill');
  await radio('Names', 'No').check();

  // Above the student's age: folded away, can be answered, and counts in no percentage.
  await expect(item(theirs, `Argues ${run}`)).toHaveCount(0);
  await theirs.getByRole('button', { name: "Items above the student's age" }).click();
  await radio('Argues', 'Yes').check();
  const rated = item(theirs, rating.nameEn);
  await rated.getByRole('radio', { name: '6', exact: true }).check();
  await expect(theirs.getByText('The percentages are of the last save.')).toBeVisible();
  await expectNoViolations(theirs, 'section form with a checklist');
  await theirs.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(filled.locator('.percentage')).toHaveText(['100%', '0%']);
  await expect(theirs.locator('.skill-areas dd')).toHaveText(['50%']);
  await expect(theirs.getByText('The percentages are of the last save.')).toHaveCount(0);

  // A 6 is below the school's line of 7, and a "no" is a weak point. What was not assessed is none.
  await expect(theirs.locator('.weak-point-line')).toContainText('Weak-point line: 7');
  await expect(rated).toContainText('Weak point');
  await expect(item(theirs, `Names ${run}`)).toContainText('Weak point');
  await expect(waves).not.toContainText('Weak point');

  // The weak point of the checklist comes first and filled in; the other one needs a decision before signing.
  await theirs.getByRole('button', { name: 'Sign', exact: true }).click();
  dialog = theirs.getByRole('dialog');
  const weak = dialog.locator('.weak-point');
  await expect(weak).toHaveCount(2);
  await expect(weak.nth(0)).toContainText(`Names ${run}`);
  await expect(weak.nth(0).getByRole('radio', { name: 'Add to IEP' })).toBeChecked();
  await expect(weak.nth(0).getByLabel('Priority')).toHaveValue('1');
  await dialog.getByRole('button', { name: 'Sign', exact: true }).click();
  await expect(weak.nth(1)).toContainText('Choose the proposed decision.');
  await expectNoViolations(theirs, 'review before signing', 'app-sign-section-dialog');
  await weak.nth(1).getByRole('radio', { name: 'Monitor' }).check();
  await weak.nth(1).getByLabel('Priority').fill('2');
  await dialog
    .locator('.strength')
    .filter({ hasText: `Points ${run}` })
    .getByRole('checkbox')
    .check();
  // An item that is not assessed does not hold up the signing.
  await dialog.getByRole('button', { name: 'Sign', exact: true }).click();
  await expect(theirs.getByText('Signed by')).toBeVisible();
  await expect(waves).toContainText('Not assessed');
  await expect(waves).toContainText('Was ill');
  const proposed = theirs.locator('app-section-proposals .proposal');
  await expect(proposed).toHaveCount(3);
  await expect(proposed.nth(0)).toContainText('Add to IEP');
  await expect(proposed.nth(1)).toContainText('Monitor');
  await expect(proposed.nth(2)).toContainText('Strength');
  await expect(proposed.nth(0)).toContainText('Mohamed');
  await expectNoViolations(theirs, 'signed section with proposed decisions');

  // A Supervisor changes the line for this diagnosis only, and goes back to the school's.
  await page.goto(diagnosisPath);
  const line = page.locator('app-weak-point-line-card');
  await expect(line).toContainText("The school's line");
  await line.getByRole('spinbutton').fill('5');
  await line.getByRole('button', { name: 'Save the line' }).click();
  await expect(line).toContainText('Changed for this diagnosis');
  await expectNoViolations(page, 'educational diagnosis with a changed weak-point line');
  await theirs.goto(diagnosisPath);
  await expect(theirs.locator('app-weak-point-line-card')).toContainText(
    'Changed for this diagnosis',
  );
  await expect(theirs.locator('app-weak-point-line-card').getByRole('button')).toHaveCount(0);
  await theirs.goto(sectionPath);
  await expect(theirs.locator('.weak-point-line')).toContainText('Weak-point line: 5');
  await expect(rated).not.toContainText('Weak point');
  await line.getByRole('button', { name: "Go back to the school's line" }).click();
  await expect(line).toContainText("The school's line");
  await theirs.reload();
  await expect(rated).toContainText('Weak point');
  await theirs.context().close();
});

test('a cancelled educational diagnosis has no form or button left', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(120_000);
  const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'Cancelled');
  await asHeadSupervisor(page, request, 'sections-cancel');
  const theirs = await newSession(browser);
  await signIn(theirs, MOHAMED);
  await switchBranch(theirs, /Riyadh/);
  await startDiagnosis(page, theirs, studentId);
  await theirs.context().close();

  // The reason is optional.
  await page.getByRole('button', { name: 'Cancel the diagnosis' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel the diagnosis' }).click();
  await expect(page.locator('app-educational-state')).toHaveText('Cancelled');
  const content = page.locator('app-educational-diagnosis-page');
  await expect(content.getByRole('button')).toHaveCount(0);
  await expect(content.locator('form')).toHaveCount(0);
  await expectNoViolations(page, 'cancelled educational diagnosis');
});
