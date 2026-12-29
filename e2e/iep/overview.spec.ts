import { Locator, Page } from '@playwright/test';
import { overflow } from '../diagnosis/guardian-support';
import { HESSA, SARA, expect, expectNoViolations, newSession, run, signIn, test } from '../support';
import { activate, sessionPaths, startedDraft, writeWithResponsible } from './iep-support';
import { card, newPhone, running } from './session-support';

const ASKS = `Asks for help ${run}`;
const STUDENT = `Overview ${run}`;

const button = (root: Page | Locator, name: string | RegExp) =>
  root.getByRole('button', { name, exact: typeof name === 'string' });
const row = (page: Page) => page.locator('app-overview-row').filter({ hasText: STUDENT });

/** "7 students wait for your decision, 5 are worth a look": the 7. Other specs leave students there too. */
async function waiting(page: Page): Promise<number> {
  const heading = page.locator('app-overview h2').first();
  await expect(heading).toHaveText(/\d/);
  return Number(/\d+/.exec((await heading.textContent())!)![0]);
}

/**
 * The branch overview (masara_docs#103). Mohamed, a Specialist in Riyadh, records the one session that meets the mastery rule of the only
 * objective. Hessa is the Supervisor in Riyadh, and it is her home page. A new Head Supervisor comes to it from the page of the branches, and
 * Sara, the Branch Manager, only reads it. Every name is made up.
 */
test('a Supervisor confirms a mastery from their home page, and the student leaves those who wait', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const { head, theirs, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'Overview', email: 'iep-overview', discipline: 'OV', service: 'E2EIEOV' },
  );
  const objectiveId = await writeWithResponsible(head, iepId, ASKS, specialistId);
  await head.send('put', `/api/v1/iep/ieps/${iepId}/objectives/${objectiveId}`, {
    objective: {
      ...{ measurementType: 'Rating', unit: null, target: 8, direction: null, trials: null },
      ...{ minimumAttempts: null, priority: 1, strategyId: null, pointIds: [] },
      masteryRule: { sessions: 1, consecutive: true },
    },
  });
  await activate(head, iepId, { providerId: specialistId, serviceId: service.id });
  const [first] = await sessionPaths(head, iepId);
  await theirs.goto(first);
  await button(theirs, 'Start now').click();
  await expect(running(theirs)).toBeFocused();
  await button(card(theirs, ASKS), '9').click();
  await button(theirs, 'Finish session').click();
  await button(theirs.getByRole('dialog'), 'Sign').click();
  await expect(theirs.getByRole('heading', { name: 'The session is complete' })).toBeFocused();

  await test.step('the Head Supervisor comes to the branch from the page of the branches', async () => {
    await page.goto('/home');
    const branches = page.locator('app-head-supervisor .branches a');
    await branches.filter({ hasText: 'Riyadh' }).click();
    await expect(page).toHaveURL(/\/iep\/overview\//);
    await expect(row(page)).toContainText('The mastery rule is met');
    await expect(button(row(page), /^Confirm mastery/)).toBeVisible();
    await expectNoViolations(page, 'overview of a branch');
  });

  await test.step('the Branch Manager reads it without a button', async () => {
    const sara = await newSession(browser);
    await signIn(sara, SARA);
    await sara.goto('/home');
    const sentence = sara.locator('.special-education a');
    await expect(sentence).toContainText('special education student');
    await sentence.click();
    await expect(row(sara)).toContainText('The mastery rule is met');
    await expect(sara.locator('app-overview-reason :is(a, button)')).toHaveCount(0);
  });

  const hessa = await newSession(browser);
  await signIn(hessa, HESSA);
  await hessa.goto('/home');
  const before = await waiting(hessa);

  await test.step('the Supervisor narrows the rows, and opens the student', async () => {
    const mastery = button(hessa, /^Mastery \d+$/);
    await mastery.click();
    await expect(mastery).toHaveAttribute('aria-pressed', 'true');
    await expect(row(hessa)).toHaveCount(1);
    expect(await waiting(hessa)).toBe(before);
    await expect(hessa.locator('app-overview')).not.toContainText('%');

    await button(row(hessa), new RegExp(STUDENT)).first().click();
    const opened = row(hessa).locator('app-overview-student');
    await expect(opened).toContainText('Sessions held');
    await expect(opened).toContainText('None yet');
    await expectNoViolations(hessa, 'home of a Supervisor');
  });

  await test.step('confirms the mastery in place, and the number drops by one', async () => {
    await button(row(hessa), /^Confirm mastery/).click();
    await button(hessa.getByRole('dialog'), 'Confirm mastery').click();
    await expect
      .poll(async () => {
        const text = (await hessa.locator('app-overview h2').first().textContent())!;
        return Number(/\d+/.exec(text)?.[0] ?? 0);
      })
      .toBe(before - 1);
    await expect(row(hessa).filter({ hasText: 'The mastery rule is met' })).toHaveCount(0);

    // Nothing waits about the student any more, and they are still found.
    await hessa.locator('#overview-search').fill(STUDENT);
    await button(hessa, 'Search').click();
    const found = hessa.locator('app-overview-search app-overview-row');
    await expect(found).toHaveCount(1);
    await button(found, new RegExp(STUDENT)).click();
    await expect(found).toContainText('1 of');
  });

  await test.step('it fits a phone, in Arabic', async () => {
    const phone = await newPhone(browser, 'ar');
    await signIn(phone, HESSA);
    await phone.goto('/home');
    await expect(phone.locator('app-overview h2').first()).toBeVisible();
    await expect(phone.getByLabel('البحث عن طالب في التربية الخاصة')).toBeVisible();
    expect(await overflow(phone)).toBe(0);
    await expectNoViolations(phone, 'home of a Supervisor on a phone');
  });
});
