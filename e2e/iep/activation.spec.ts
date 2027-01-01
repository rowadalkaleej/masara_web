import {
  choose,
  dayFromNow,
  expect,
  expectNoViolations,
  fillDate,
  openYear,
  openedDialog,
  run,
  test,
} from '../support';
import { activate, shown, startedDraft, writeApproved } from './iep-support';

/** Every name and number here is made up. */
test('a Supervisor sees what a Draft lacks, puts it right and activates it; a specialist adds a consultation and corrects it, and so does the Supervisor', async ({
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
  const needs = plan.locator('app-activation-needs');
  await expect(needs.getByRole('listitem')).toHaveCount(3);
  await expect(plan.locator('app-guardian-view-card')).toHaveCount(0);
  await expectNoViolations(page, 'Draft that lacks something');

  // The button is held back and says why. What is missing leads to its place.
  await plan.locator('app-activation-card').getByRole('button', { name: 'Activate' }).click();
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
  await expect(plan.locator('app-activation-card')).toContainText('Nothing is missing');

  // The end of a term, and one part taken away from the guardian. The button is in sight on a phone too.
  await plan.locator('app-activation-card').getByRole('button', { name: 'Activate' }).click();
  await expect(dialog).toContainText('There is no accommodation.');
  await dialog.getByRole('radio', { name: new RegExp(`end of .?${term!.nameEn}`) }).check();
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
  await expect(plan.locator('app-activation-card').getByRole('button')).toHaveCount(0);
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
  await fillDate(log.locator('#held-on-new'), dayFromNow(-1));
  await log.locator('#topic-new').fill('Seating in class');
  await log.locator('#participants-new').fill('Mohamed and the class teacher');
  await expectNoViolations(theirs, 'form of a consultation');
  await log.getByRole('button', { name: 'Save' }).click();
  const added = log.locator('app-section-entry');
  await expect(added).toContainText('Seating in class');

  // They correct their own entry, and do not remove it.
  await expect(added.getByRole('button')).toHaveCount(1);
  await added.getByRole('button', { name: 'Edit' }).click();
  await added.locator('textarea[id^="notes-"]').fill('Try it for two weeks');
  await added.getByRole('button', { name: 'Save' }).click();
  await expect(added).toContainText('Try it for two weeks');
  await expect(added).toContainText('Corrected by');

  // The Supervisor corrects it too, and may remove it.
  await page.goto(`/iep/ieps/${iepId}`);
  const entry = plan.locator('app-consultation-card app-section-entry');
  await expect(entry.getByRole('button', { name: 'Remove' })).toBeVisible();
  await expect(
    plan.locator('app-session-service-item').getByRole('button', { name: 'Remove' }),
  ).toHaveCount(0);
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

test('a weak point that needs an objective gets one in own words, and the IEP is activated with it', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  // The catalog has no objective for the only weak point of the diagnosis.
  const { ahmed, head, theirs, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'IepPoint', email: 'iep-point', discipline: 'IT', service: 'E2EIEPO' },
  );
  await theirs.context().close();
  const iep = `/api/v1/iep/ieps/${iepId}`;
  await head.send('put', `${iep}/placement`, { kind: 'ResourceRoom' });
  await head.post(`${iep}/session-services`, {
    serviceId: service.id,
    providerId: specialistId,
    mode: 'Individual',
  });
  // Its terms are offered as the end of the IEP, beside another day.
  await openYear(ahmed);

  await page.goto(`/iep/ieps/${iepId}`);
  const plan = page.locator('app-iep-plan');
  const needs = plan.locator('app-activation-needs');
  const dialog = page.getByRole('dialog');
  const point = plan.locator('.uncovered li').filter({ hasText: `Rating IT ${run}` });
  await expect(point).toContainText('Needs an objective');
  await expect(point.getByRole('button', { name: 'See the objectives' })).toHaveCount(0);
  await expect(needs.getByRole('listitem')).toHaveCount(1);
  await expect(needs).toContainText('No approved objective');

  const words = `Says what he sees ${run}`;
  await point.getByRole('button', { name: 'Write in own words' }).click();
  await openedDialog(page);
  await expect(dialog).toContainText(`Rating IT ${run}`);
  await dialog.locator('#performance-en-new').fill(words);
  await dialog.locator('#condition-en-new').fill('With a picture book');
  await dialog.locator('#criterion-en-new').fill('8 of 10');
  await dialog.getByRole('button', { name: 'Send to the Supervisors' }).click();
  await expect(dialog).toHaveCount(0);

  // The point waits no longer, and the objective waits for a Supervisor.
  const objective = plan.locator('app-objective-item').filter({ hasText: words });
  await expect(objective).toContainText('Own words, waiting for a Supervisor');
  await expect(objective).toContainText(`Rating IT ${run}`);
  await expect(point).toHaveCount(0);
  await expect(needs).toContainText('No approved objective');

  await objective.getByRole('button', { name: 'Approve' }).click();
  await dialog.getByRole('button', { name: 'Approve' }).click();
  await expect(objective).toContainText('Own words, approved for this IEP');
  await objective.getByRole('button', { name: 'Change the responsible person' }).click();
  await choose(objective.getByRole('combobox', { name: 'Responsible' }), /Mohamed/);
  await objective.getByRole('button', { name: 'Save' }).click();
  await expect(plan.locator('app-activation-card')).toContainText('Nothing is missing');

  await plan.locator('app-activation-card').getByRole('button', { name: 'Activate' }).click();
  await openedDialog(page);
  await dialog.getByRole('radio', { name: 'Another day' }).check();
  await fillDate(dialog.locator('#iep-end-date'), dayFromNow(100));
  await dialog.getByRole('button', { name: 'Activate the IEP' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(plan.locator('.facts app-iep-status')).toHaveText('Active');
  await expect(objective).toContainText(`Rating IT ${run}`);
  await expect(plan.locator('.uncovered')).toHaveCount(0);
});

test('a Supervisor changes what the guardian sees of an Active IEP, and records the team meeting with a signed copy, which a specialist opens', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const { head, theirs, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'IepMeeting', email: 'iep-meeting', discipline: 'IM', service: 'E2EIEMA' },
  );
  await activate(head, iepId, { providerId: specialistId, serviceId: service.id });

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
  await fillDate(meeting.locator('#meeting-held-on'), dayFromNow(-1));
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
