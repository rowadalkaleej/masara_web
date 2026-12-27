import { expect, expectNoViolations, run, test } from '../support';
import { activate, cancelIep, recordReview, startedDraft } from './iep-support';

interface Objectives {
  academicServices: { objectives: { id: string; status: string }[] }[];
  skillServices: { objectives: { id: string; status: string }[] }[];
}

/**
 * The reviews of an IEP (masara_docs#84). A new Head Supervisor records and corrects them. Mohamed, a Specialist on the care team,
 * adds his view. Every name and number here is made up.
 */
test('a Supervisor records a review with a file, to which a specialist adds a view; the Supervisor corrects it, starts a re-diagnosis from there and removes it; a cancelled IEP keeps its reviews to read', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(300_000);
  const { head, theirs, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'IepReviews', email: 'iep-reviews', discipline: 'IW', service: 'E2EIEWA' },
  );
  const card = page.locator('app-reviews-card');
  const plan = page.locator('app-iep-plan');
  const review = card.locator('app-review-item');

  // A Draft has no part for reviews.
  await page.goto(`/iep/ieps/${iepId}`);
  await expect(plan.locator('app-history-card li').first()).toBeVisible();
  await expect(card).toHaveCount(0);

  await activate(head, iepId, { providerId: specialistId, serviceId: service.id });
  const statuses = async () => {
    const iep = await head.get<Objectives>(`/api/v1/iep/ieps/${iepId}`);
    return [...iep.academicServices, ...iep.skillServices].flatMap((g) =>
      g.objectives.map(({ id, status }) => ({ id, status })),
    );
  };
  const before = await statuses();
  expect(before.length).toBeGreaterThan(0);

  // While there is none, the specialist sees nothing of it.
  await theirs.goto(`/iep/ieps/${iepId}`);
  await expect(theirs.locator('.facts app-iep-status')).toHaveText('Active');
  await expect(theirs.locator('app-reviews-card')).toHaveCount(0);

  await page.goto(`/iep/ieps/${iepId}`);
  await expect(card).toContainText('A review is optional.');
  await card.getByRole('button', { name: 'Record a review' }).click();
  await expect(card.locator('#reviewed-on-new')).toBeFocused();
  await expect(card.locator('#reviewed-on-new')).not.toHaveValue('');
  const goals = card.getByRole('radiogroup');
  const count = await goals.count();
  expect(count).toBeGreaterThan(0);
  await expect(card.getByRole('radio', { checked: true })).toHaveCount(0);
  await expectNoViolations(page, 'form of a review');
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoViolations(page, 'form of a review on a phone');
  // The first goal with the keyboard.
  await goals.first().getByRole('radio', { name: 'Continue' }).focus();
  await page.keyboard.press('Space');
  for (let i = 1; i < count; i++) {
    await goals.nth(i).getByRole('radio', { name: 'Continue' }).check();
  }
  await page.setViewportSize(size);
  const words = `Reads aloud every day ${run}`;
  await card.locator('#recommendations-new').fill(words);
  await card.getByRole('button', { name: 'Save' }).click();
  await expect(review).toHaveCount(1);
  await expect(review).toContainText(words);
  await review.locator('input[type=file]').setInputFiles({
    name: 'review.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
  });
  await review.getByRole('button', { name: 'Attach the file' }).click();
  await expect(review.getByRole('button', { name: 'Download review.pdf' })).toBeVisible();
  await expectNoViolations(page, 'review with a file');

  // The specialist reads it and opens the file. Their own view is all that they can write.
  await theirs.reload();
  const read = theirs.locator('app-review-item');
  await expect(read).toContainText(words);
  await expect(theirs.locator('app-reviews-card').getByRole('button')).toHaveText([
    /review\.pdf/,
    'Add my view',
  ]);
  const download = theirs.waitForEvent('download');
  await read.getByRole('button', { name: 'Download review.pdf' }).click();
  expect((await download).suggestedFilename()).toBe('review.pdf');
  await read.getByRole('button', { name: 'Add my view' }).click();
  await read.getByLabel('My view').fill('He asks for books');
  await expectNoViolations(theirs, 'form of a view');
  await read.getByRole('button', { name: 'Save' }).click();
  await expect(read).toContainText('He asks for books');
  await read.getByRole('button', { name: 'Change my view' }).click();
  await read.getByLabel('My view').fill('He chooses his own books');
  await read.getByRole('button', { name: 'Save' }).click();
  await expect(read).toContainText('He chooses his own books');
  await expect(read).toContainText('changed on');
  await expect(read.getByRole('button', { name: /^(Edit|Remove)/ })).toHaveCount(0);

  // "Stop" is a record: the objectives stay as they are.
  await page.reload();
  await expect(review).toContainText('He chooses his own books');
  await review.getByRole('button', { name: /^Edit/ }).click();
  await review.getByRole('radio', { name: 'Stop' }).first().check();
  await review.getByRole('button', { name: 'Save' }).click();
  await expect(review.locator('form').getByRole('radio')).toHaveCount(0);
  await expect(review.locator('dd').filter({ hasText: /^\s*Stop\s*$/ })).toHaveCount(1);
  await expect(review).toContainText('Corrected by');
  await expect(review).toContainText('He chooses his own books');
  expect(await statuses()).toEqual(before);
  await expect(plan.locator('app-history-card')).toContainText('Review corrected');

  // Nothing starts before it is confirmed.
  await card.getByRole('button', { name: 'Start a re-diagnosis' }).click();
  const start = page.locator('app-start-re-diagnosis-dialog');
  await expect(start).toContainText('Copied from:');
  await start.getByRole('button', { name: 'Start the re-diagnosis' }).click();
  await expect(page).toHaveURL(/\/diagnosis\/educational-diagnoses\//);
  await page.goto(`/iep/ieps/${iepId}`);
  await expect(review).toHaveCount(1);
  await expect(card.getByRole('button', { name: 'Start a re-diagnosis' })).toHaveCount(0);

  await review.getByRole('button', { name: /^Remove/ }).click();
  const question = page.getByRole('dialog');
  await expect(question).toContainText('the views of the care team and the file go with it');
  await expectNoViolations(page, 'question before a review is removed');
  await question.getByRole('button', { name: 'Remove' }).click();
  await expect(review).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Reviews', exact: true })).toBeFocused();
  await expect(plan.locator('app-history-card')).toContainText('Review removed');

  // Two more. The IEP ends, and they stay: the latest open, and the other one a line that opens.
  await recordReview(head, iepId, { reviewedDaysAgo: 2, recommendations: 'Shorter tasks' });
  await recordReview(head, iepId, { reviewedDaysAgo: 1, recommendations: 'Longer tasks' });
  await cancelIep(head, iepId);
  for (const reader of [page, theirs]) {
    await reader.goto(`/iep/ieps/${iepId}`);
    const kept = reader.locator('app-reviews-card');
    await expect(kept.locator('app-review-item')).toHaveCount(2);
    await expect(kept.getByText('Longer tasks')).toBeVisible();
    await expect(kept.getByText('Shorter tasks')).toBeHidden();
    await kept.locator('summary').last().press('Enter');
    await expect(kept.getByText('Shorter tasks')).toBeVisible();
    await expect(kept.getByRole('button')).toHaveCount(0);
    await expect(kept.locator('form, input, textarea')).toHaveCount(0);
    await expectNoViolations(reader, 'reviews of a cancelled IEP');
  }

  await theirs.context().close();
});
