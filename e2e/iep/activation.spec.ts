import { APIRequestContext, Browser, Page } from '@playwright/test';
import { discipline, startDiagnosis } from '../diagnosis/sections-support';
import {
  AHMED,
  ApiAs,
  MOHAMED,
  applicant,
  asHeadSupervisor,
  choose,
  dayFromNow,
  expect,
  expectNoViolations,
  newSession,
  openYear,
  run,
  signIn,
  switchBranch,
  test,
} from '../support';
import { activate, approveEligible, draftOf, makeLinked, writeApproved } from './iep-support';

/** `2026-06-25` as the pages show it. */
const shown = (day: string) => day.split('-').reverse().join('/');

/**
 * A Draft that a new Head Supervisor, who may act for a student of any branch, has started. Mohamed, a Specialist in Riyadh,
 * signed the only section, so he is on the care team. Ahmed, the Organization Administrator, registers the student.
 */
async function startedDraft(
  { page, request, browser }: { page: Page; request: APIRequestContext; browser: Browser },
  names: { about: string; email: string; discipline: string; service: string },
) {
  const ahmed = await ApiAs.signIn(request, AHMED);
  const studentId = await applicant(ahmed, names.about);
  const head = await asHeadSupervisor(page, request, names.email);
  const { picked, rating, category } = await discipline(head, studentId, names.discipline);
  const service = await makeLinked(head, '/api/v1/catalog/services', names.service, category.id, {
    mode: 'Individual',
    sessionMinutes: 45,
    sessionsPerWeek: 2,
  });

  const theirs = await newSession(browser);
  await signIn(theirs, MOHAMED);
  await switchBranch(theirs, /Riyadh Branch/);
  await startDiagnosis(page, theirs, studentId);
  await approveEligible(page, theirs, {
    discipline: picked.nameEn,
    item: rating.nameEn,
    category: category.nameEn,
  });
  const iepId = await draftOf(head, studentId);
  await head.post(`/api/v1/iep/ieps/${iepId}/start`, null);
  return { ahmed, head, theirs, studentId, iepId, service };
}

/** Every name and number here is made up. */
test('a Supervisor sees what a Draft lacks, puts it right and activates it; a specialist adds a consultation, which the Supervisor corrects', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const { ahmed, head, theirs, studentId, iepId, service } = await startedDraft(
    { page, request, browser },
    { about: 'IepActivation', email: 'iep-activation', discipline: 'IC', service: 'E2EIECA' },
  );
  const words = `Waits for a turn ${run}`;
  await writeApproved(head, iepId, words);
  const term = (await openYear(ahmed)).terms.find((t) => t.endDate >= dayFromNow(1));
  expect(term, 'a term of the open year that has not ended').toBeTruthy();

  // What it lacks is on the page before anybody presses Activate.
  await page.goto(`/iep/ieps/${iepId}`);
  const plan = page.locator('app-iep-plan');
  const needs = plan.locator('app-activation-card');
  await expect(needs.getByRole('listitem')).toHaveCount(3);
  await expect(plan.locator('app-guardian-view-card')).toHaveCount(0);
  await expectNoViolations(page, 'Draft that lacks something');

  // The button is held back and says why. What is missing leads to its place.
  await needs.getByRole('button', { name: 'Activate' }).click();
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: 'Activate the IEP' });
  await expect(confirm).toBeDisabled();
  await expect(dialog).toContainText('something is still missing');
  await expectNoViolations(page, 'activation that is held back');
  await dialog.getByRole('button', { name: 'No placement is chosen.' }).click();
  await expect(dialog).toHaveCount(0);
  const placement = plan.locator('app-placement-card');
  await expect(placement.getByRole('heading', { name: 'Placement' })).toBeFocused();
  await placement.getByRole('button', { name: 'Choose the placement' }).click();
  await placement.getByRole('radio', { name: 'Resource room' }).check();
  await placement.getByRole('button', { name: 'Save' }).click();
  await expect(needs.getByRole('listitem')).toHaveCount(2);

  await needs.getByRole('button', { name: /^No approved objective/ }).click();
  await expect(page.getByRole('heading', { name: words })).toBeFocused();
  const objective = plan.locator('app-objective-item').filter({ hasText: words });
  await objective.getByRole('button', { name: 'Change the responsible person' }).click();
  await choose(objective.getByRole('combobox', { name: 'Responsible' }), /Mohamed/);
  await objective.getByRole('button', { name: 'Save' }).click();
  await expect(needs.getByRole('listitem')).toHaveCount(1);

  await needs.getByRole('button', { name: /^No session service/ }).click();
  await expect(page.getByRole('heading', { name: 'Session services' })).toBeFocused();
  await page.getByRole('button', { name: 'Add services' }).click();
  const offered = dialog.locator('.offered').filter({ hasText: service.nameEn });
  await offered.getByRole('checkbox').check();
  await offered.getByRole('radio', { name: 'Session service' }).check();
  await dialog.getByRole('button', { name: 'Fill them in' }).click();
  await choose(dialog.locator('#provider-new'), /Mohamed/);
  await dialog.getByRole('button', { name: 'Add the service' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(needs).toContainText('Nothing is missing');

  // The end of a term, and one part taken away from the guardian. The button is in sight on a phone too.
  await needs.getByRole('button', { name: 'Activate' }).click();
  await expect(dialog).toContainText('There is no accommodation.');
  await dialog.getByRole('radio', { name: `end of ${term!.nameEn}` }).check();
  const part = (name: string) => dialog.getByRole('checkbox', { name, exact: true });
  await part('Services').check();
  await part('Placement').uncheck();
  await expect(part('Medical information')).not.toBeChecked();
  await expectNoViolations(page, 'activation');
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(confirm).toBeInViewport();
  await expectNoViolations(page, 'activation on a phone');
  await page.setViewportSize(size);
  await confirm.click();
  await expect(dialog).toHaveCount(0);

  const facts = plan.locator('.facts');
  await expect(facts.locator('app-iep-status')).toHaveText('Active');
  await expect(facts).toContainText(shown(term!.endDate));
  await expect(facts).not.toContainText('Activate by');
  await expect(needs.getByRole('button')).toHaveCount(0);
  const view = plan.locator('app-guardian-view-card');
  await expect(view).toContainText('Services');
  await expect(view).not.toContainText('Placement');
  await expect(plan.locator('app-session-service-item')).toContainText('that of the IEP');
  await expect(plan.locator('app-history-card')).toContainText('IEP activated');
  await plan.getByRole('button', { name: 'Add the consultation log' }).click();
  await expect(plan.locator('app-consultation-card')).toContainText('No consultation yet.');
  await expectNoViolations(page, 'Active IEP');

  await page.goto(`/iep/students/${studentId}`);
  await expect(page.locator('.card')).toContainText(shown(term!.endDate));

  // The specialist on the care team reads it, and has nothing to change it with but the log.
  await theirs.goto(`/iep/ieps/${iepId}`);
  await expect(theirs.locator('.facts app-iep-status')).toHaveText('Active');
  await expect(theirs.locator('app-guardian-view-card')).toContainText('Services');
  for (const where of [
    '.facts',
    'app-activation-card',
    'app-guardian-view-card',
    'app-placement-card',
    'app-session-service-item',
    'app-settings-card',
  ]) {
    await expect(theirs.locator(where).getByRole('button')).toHaveCount(0);
  }
  await expect(theirs.locator('app-team-meeting-card')).toHaveCount(0);
  const log = theirs.locator('app-consultation-card');
  await log.getByRole('button', { name: 'Add a consultation' }).click();
  await log.locator('#held-on-new').fill(dayFromNow(-1));
  await log.locator('#topic-new').fill('Seating in class');
  await log.locator('#participants-new').fill('Mohamed and the class teacher');
  await expectNoViolations(theirs, 'form of a consultation');
  await log.getByRole('button', { name: 'Save' }).click();
  const added = log.locator('app-section-entry');
  await expect(added).toContainText('Seating in class');
  await expect(added.getByRole('button')).toHaveCount(0);

  // The Supervisor corrects it.
  await page.goto(`/iep/ieps/${iepId}`);
  const entry = plan.locator('app-consultation-card app-section-entry');
  await entry.getByRole('button', { name: 'Edit' }).click();
  await entry.locator('textarea[id^="outcome-"]').fill('He sits in the front row');
  await entry.getByRole('button', { name: 'Save' }).click();
  await expect(entry).toContainText('He sits in the front row');
  await expect(entry).toContainText('Corrected by');
  await theirs.reload();
  await expect(added).toContainText('He sits in the front row');
  await expectNoViolations(theirs, 'Active IEP as a specialist');

  await theirs.context().close();
});

test('a Supervisor changes what the guardian sees of an Active IEP, and records the team meeting with a signed copy, which a specialist opens', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const { head, theirs, iepId, service } = await startedDraft(
    { page, request, browser },
    { about: 'IepMeeting', email: 'iep-meeting', discipline: 'IM', service: 'E2EIEMA' },
  );
  const { careTeam } = await head.get<{ careTeam: { user: { id: string; fullName: string } }[] }>(
    `/api/v1/iep/ieps/${iepId}`,
  );
  await activate(head, iepId, { providerId: careTeam[0].user.id, serviceId: service.id });

  await page.goto(`/iep/ieps/${iepId}`);
  const view = page.locator('app-guardian-view-card');
  await expect(view).toContainText('Goals and objectives and Services');
  await view.getByRole('button', { name: 'Edit' }).click();
  await view.getByRole('checkbox', { name: 'Family role' }).check();
  await expectNoViolations(page, "form of the guardian's parts");
  await view.getByRole('button', { name: 'Save' }).click();
  await expect(view.getByRole('checkbox')).toHaveCount(0);
  await expect(view).toContainText('Family role');

  const meeting = page.locator('app-team-meeting-card');
  await meeting.getByRole('button', { name: 'Record the meeting' }).click();
  await meeting.locator('#meeting-held-on').fill(dayFromNow(-1));
  await meeting.locator('#meeting-attendees').fill('Mohamed and the mother');
  await expectNoViolations(page, 'form of the team meeting');
  await meeting.getByRole('button', { name: 'Save' }).click();
  await expect(meeting).toContainText('Mohamed and the mother');
  for (const name of ['first.pdf', 'signed.pdf']) {
    await meeting.locator('#signed-copy').setInputFiles({
      name,
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
    });
    await meeting.getByRole('button', { name: /^(Attach|Replace) the signed copy/ }).click();
    await expect(meeting.getByRole('button', { name: `Download ${name}` })).toBeVisible();
  }
  await expect(meeting.locator('.earlier')).toContainText('first.pdf');
  await expectNoViolations(page, 'team meeting with a signed copy');

  await theirs.goto(`/iep/ieps/${iepId}`);
  const read = theirs.locator('app-team-meeting-card');
  await expect(read.getByRole('button')).toHaveCount(1);
  const download = theirs.waitForEvent('download');
  await read.getByRole('button', { name: 'Download signed.pdf' }).click();
  expect((await download).suggestedFilename()).toBe('signed.pdf');
  await meeting.getByRole('button', { name: 'Who opened it' }).first().click();
  await expect(page.getByRole('dialog')).toContainText(/Mohamed/);

  await theirs.context().close();
});
