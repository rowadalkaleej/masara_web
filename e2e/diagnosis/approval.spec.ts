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
import { discipline, inStandardSet, item, startDiagnosis } from './sections-support';

/**
 * The Supervisor's single review (masara_docs#75). Mohamed, a Specialist in Riyadh, fills and signs the only section.
 * A new Head Supervisor, who may act for a student of any branch, reviews the diagnosis and approves it. Ahmed, the
 * Organization Administrator, registers the student. Every name and number here is made up.
 */
test('a Supervisor reviews every proposed decision, records the result and approves in one screen', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(180_000);
  const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'Approval');
  const head = await asHeadSupervisor(page, request, 'approval');
  const { picked, area, rating, quantity, category } = await discipline(head, studentId, 'AP');
  const onTheLine = `On the line ${run}`;
  const { id: onTheLineId } = await head.post<{ id: string }>('/api/v1/catalog/skill-items', {
    code: code('APOL'),
    nameAr: onTheLine,
    nameEn: onTheLine,
    parentId: area,
    attributes: { discipline: picked.id, type: 'Rating' },
  });
  await inStandardSet(head, onTheLineId);
  const theirs = await newSession(browser);
  await signIn(theirs, MOHAMED);
  await switchBranch(theirs, /Riyadh Branch/);
  await startDiagnosis(page, theirs, studentId);
  const diagnosisPath = new URL(page.url()).pathname;
  const reviewLink = page.getByRole('link', { name: 'Review and approve' });
  await expect(reviewLink).toHaveCount(0);

  await page.getByRole('button', { name: 'Pick a section' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.locator('#section-discipline').click();
  await page.getByRole('option', { name: picked.nameEn }).click();
  await dialog.locator('#section-staff-search').fill('Mohamed');
  await dialog.getByRole('button', { name: /Mohamed/ }).click();
  const section = page.locator('app-sections-card .section');
  await expect(section).toContainText('0 / 3');
  const sectionPath = (await section.getByRole('link').getAttribute('href'))!;

  // Two weak points, and a 7, which is none with the school's line of 7.
  await theirs.goto(sectionPath);
  await item(theirs, rating.nameEn).getByRole('radio', { name: '4', exact: true }).check();
  await item(theirs, quantity.nameEn).getByRole('spinbutton').fill('5');
  await item(theirs, onTheLine).getByRole('radio', { name: '7', exact: true }).check();
  await theirs.getByRole('button', { name: 'Sign', exact: true }).click();
  dialog = theirs.getByRole('dialog');
  const weak = (name: string) => dialog.locator('.weak-point').filter({ hasText: name });
  await expect(dialog.locator('.weak-point')).toHaveCount(2);
  await weak(rating.nameEn).getByRole('radio', { name: 'Add to IEP' }).check();
  await weak(rating.nameEn).getByLabel('Priority').fill('2');
  await weak(quantity.nameEn).getByRole('radio', { name: 'Monitor' }).check();
  await weak(quantity.nameEn).getByLabel('Priority').fill('1');
  await dialog.getByRole('button', { name: 'Sign', exact: true }).click();
  await expect(theirs.getByText('Signed by')).toBeVisible();

  // The last section is signed, so the diagnosis is Submitted. The review is for Supervisors only.
  await theirs.goto(diagnosisPath);
  await expect(theirs.locator('app-educational-state')).toHaveText('Submitted');
  await expect(theirs.getByRole('link', { name: 'Review and approve' })).toHaveCount(0);
  await theirs.goto(`${diagnosisPath}/review`);
  await expect(theirs).toHaveURL(/\/forbidden/);

  // With a higher line the 7 becomes a weak point that nobody proposed anything for.
  await page.goto(diagnosisPath);
  const line = page.locator('app-weak-point-line-card');
  await line.getByRole('spinbutton').fill('8');
  await line.getByRole('button', { name: 'Save the line' }).click();
  await expect(line).toContainText('Changed for this diagnosis');
  await reviewLink.click();
  await expect(page).toHaveURL(`${diagnosisPath}/review`);
  await expect(page.getByText('Nothing on this page is saved until you approve.')).toBeVisible();

  const rows = page.locator('app-review-section-card [data-item]');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText(quantity.nameEn);
  await expect(rows.nth(0).getByRole('radio', { name: 'Monitor' })).toBeChecked();
  await expect(rows.nth(1)).toContainText(rating.nameEn);
  await expect(rows.nth(1)).toContainText('Mohamed');
  await expect(rows.nth(1).getByRole('radio', { name: 'Add to IEP' })).toBeChecked();
  await expect(rows.nth(1).getByLabel('Priority')).toHaveValue('2');
  await expect(rows.nth(2)).toContainText(onTheLine);
  await expect(rows.nth(2)).toContainText('No proposed decision');
  await expect(page.locator('.medical-categories')).toContainText(category.nameEn);
  await expect(page.locator('#approval-category')).toHaveValue('');

  // Nothing goes out while a decision, the category or the outcome is missing.
  const approve = page.getByRole('button', { name: 'Approve the educational diagnosis' });
  await approve.click();
  await expect(page.locator('.bar')).toContainText('Some fields need attention.');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expectNoViolations(page, 'review with missing fields');

  await rows.nth(0).getByRole('radio', { name: 'Add to IEP' }).check();
  await rows.nth(2).getByRole('radio', { name: 'No action' }).check();
  await page.locator('#approval-category').fill(category.nameEn);
  await page.getByRole('option', { name: category.nameEn }).click();
  await page.locator('#approval-degree').click();
  await page.getByRole('option', { name: 'Moderate' }).click();
  await page.locator('#approval-recommendations').fill('Small groups');
  await page.getByRole('radio', { name: 'Under observation' }).check();
  await expect(page.getByLabel('Review date')).toBeVisible();
  await page.getByRole('radio', { name: 'Eligible', exact: true }).check();
  await expect(page.getByLabel('Review date')).toHaveCount(0);
  await expectNoViolations(page, 'filled review');

  // Leaving asks first: nothing is saved.
  await page.locator('.bar').getByRole('link', { name: 'Cancel' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(`${diagnosisPath}/review`);

  await approve.click();
  dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('After approval nothing can be changed');
  await dialog.getByRole('button', { name: 'Approve the educational diagnosis' }).click();
  await expect(page).toHaveURL(diagnosisPath);
  await expect(page.locator('app-educational-state')).toHaveText('Approved');
  const result = page.locator('app-diagnosis-result-card');
  await expect(result).toContainText(category.nameEn);
  await expect(result).toContainText('Moderate');
  await expect(result).toContainText('Small groups');
  await expect(result).toContainText('Eligible');
  await expect(result).toContainText('Head Supervisor');
  const content = page.locator('app-educational-diagnosis-page');
  // Only what the guardian sees can still be changed.
  await expect(
    content.getByRole('button').filter({ hasNotText: 'Hide from the guardian' }),
  ).toHaveCount(0);
  await expect(content.locator('form')).toHaveCount(0);
  await expectNoViolations(page, 'approved educational diagnosis');

  // Each decision keeps who proposed it beside who confirmed it.
  await page.goto(sectionPath);
  const changed = page
    .locator('app-section-proposals .proposal')
    .filter({ hasText: quantity.nameEn });
  await expect(changed.locator('.proposed')).toContainText('Monitor');
  await expect(changed.locator('.proposed')).toContainText('Mohamed');
  await expect(changed.locator('.confirmed')).toContainText('Add to IEP');
  await expect(changed.locator('.confirmed')).toContainText('Head Supervisor');
  await expect(page.locator('app-section-page').getByRole('button')).toHaveCount(0);
  await expect(page.locator('app-section-page form')).toHaveCount(0);
  await expectNoViolations(page, 'section of an approved diagnosis');

  // Every reader sees the category and the degree, and where they come from.
  await theirs.goto(`/diagnosis/students/${studentId}`);
  const current = theirs.locator('app-current-category-card');
  await expect(current).toContainText(category.nameEn);
  await expect(current).toContainText('Moderate');
  await current.getByRole('link').click();
  await expect(theirs).toHaveURL(diagnosisPath);
  await theirs.context().close();
});
