import {
  chooseMore,
  dayFromNow,
  expect,
  expectNoViolations,
  fillDate,
  openYear,
  openedDialog,
  run,
  test,
} from '../support';
import {
  activate,
  complete,
  fromMenu,
  makeLinked,
  shown,
  startedDraft,
  writeWithResponsible,
} from './iep-support';

/** Renewing, reopening and deleting an IEP (masara_docs#85). Every name and number here is made up. */
test('a Supervisor prepares the next IEP from the Active one, chooses which objectives go on, and activates it, which completes the first', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const { ahmed, head, theirs, studentId, iepId, service, category, specialistId } =
    await startedDraft(
      { page, request, browser },
      { about: 'IepNext', email: 'iep-next', discipline: 'IN', service: 'E2EIENA' },
    );
  // Its terms are among the end dates to choose from.
  await openYear(ahmed);
  const first = `/api/v1/iep/ieps/${iepId}`;
  const goesOn = `Asks for a break ${run}`;
  const wasStopped = `Ties his shoes ${run}`;
  await writeWithResponsible(head, iepId, goesOn, specialistId);
  const stoppedId = await writeWithResponsible(head, iepId, wasStopped, specialistId);
  const time = await makeLinked(head, '/api/v1/catalog/accommodations', 'E2EIENB', category.id, {
    type: 'Tests',
  });
  await head.post(`${first}/accommodations`, {
    accommodationId: time.id,
    forAllSubjects: true,
    subjectIds: [],
    note: null,
  });
  await activate(head, iepId, { providerId: specialistId, serviceId: service.id });
  await head.post(`${first}/objectives/${stoppedId}/stop`, { reason: 'Too hard for now' });

  await page.goto(`/iep/ieps/${iepId}`);
  await chooseMore(page, 'Prepare next IEP');
  const question = page.getByRole('dialog');
  await expect(question).toContainText('stays as it is until the next one is activated');
  await expectNoViolations(page, 'question about the next IEP');
  await question.getByRole('button', { name: 'Prepare next IEP' }).click();

  // It opens on its first screen, like any Draft.
  await page.getByRole('button', { name: 'Start the IEP' }).click();
  const plan = page.locator('app-iep-plan');
  await expect(plan.locator('.facts app-iep-status')).toHaveText('Draft');
  expect(new URL(page.url()).pathname).not.toBe(`/iep/ieps/${iepId}`);
  const card = plan.locator('app-carried-over-card');
  await expect(card).toContainText('This draft was prepared from');
  await expect(card).toContainText('Which objectives go on?');
  await expect(plan.locator('app-session-service-item')).toContainText(service.nameEn);
  await expect(plan.locator('app-accommodations-part')).toContainText(time.nameEn);
  await expect(plan.locator('app-objective-item')).toHaveCount(0);
  await expectNoViolations(page, 'card about the IEP before');

  await card.getByRole('button', { name: 'Choose the objectives' }).click();
  const list = page.locator('app-carry-objectives-dialog');
  await expect(list).toContainText('Mastered objectives are not in this list.');
  await expect(list.getByRole('checkbox', { name: goesOn })).toBeChecked();
  await expect(list.getByRole('checkbox', { name: wasStopped })).not.toBeChecked();
  await expect(list.locator('.offered').filter({ hasText: wasStopped })).toContainText(
    'Too hard for now',
  );
  await expectNoViolations(page, 'ticklist of the objectives that go on');
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  const send = list.getByRole('button', { name: 'Carry over the chosen ones' });
  await expect(send).toBeInViewport();
  await expect(list.getByRole('button', { name: 'None goes on' })).toBeInViewport();
  await expectNoViolations(page, 'ticklist on a phone');
  await page.setViewportSize(size);
  await send.click();
  await expect(list).toHaveCount(0);
  await expect(plan.locator('app-objective-item')).toHaveCount(1);
  await expect(plan.locator('app-objective-item')).toContainText(goesOn);
  await expect(card).not.toContainText('Which objectives go on?');
  await expect(card.getByRole('button', { name: 'Carry over more objectives' })).toBeVisible();
  await expect(plan.locator('app-history-card')).toContainText('Objectives carried over');

  // Without the confirmation there is no activation.
  await plan.locator('app-activation-card').getByRole('button', { name: 'Activate' }).click();
  await openedDialog(page);
  const dialog = page.locator('app-activate-dialog');
  const confirm = dialog.getByRole('button', { name: 'Activate the IEP' });
  await expect(dialog).toContainText('The active IEP is completed at the same moment');
  await dialog.getByRole('radio', { name: 'Another day' }).check();
  await fillDate(dialog.locator('#iep-end-date'), dayFromNow(250));
  await expect(confirm).toBeDisabled();
  await expectNoViolations(page, 'activation that completes another IEP');
  await dialog.getByRole('checkbox', { name: 'Yes, complete that IEP' }).check();
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  await expect(plan.locator('.facts app-iep-status')).toHaveText('Active');

  await plan.locator('.facts app-iep-link').getByRole('link').click();
  await expect(page).toHaveURL(`/iep/ieps/${iepId}`);
  const end = plan.locator('app-end-card');
  await expect(end).toContainText('This IEP is completed');
  await expect(end).toContainText('Because the next one was activated');
  // Another IEP is Active, so this one is not reopened.
  await expect(end.getByRole('button')).toHaveCount(0);

  await page.goto(`/iep/students/${studentId}`);
  await expect(page.locator('app-iep-status')).toHaveText(['Active', 'Completed']);
  await expect(page.getByRole('button', { name: 'Prepare next IEP' })).toHaveCount(1);
  await expectNoViolations(page, 'list with the next IEP');

  await theirs.context().close();
});

test('a Supervisor reopens an IEP that was completed by mistake, with a reason and a new end date', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const { head, theirs, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'IepReopen', email: 'iep-reopen', discipline: 'IR', service: 'E2EIERA' },
  );
  await activate(head, iepId, { providerId: specialistId, serviceId: service.id });
  await complete(head, iepId);

  // Who only reads it is not offered to reopen it.
  await theirs.goto(`/iep/ieps/${iepId}`);
  await expect(theirs.locator('app-end-card')).toContainText('This IEP is completed');
  await expect(theirs.getByRole('button', { name: 'Reopen this IEP' })).toHaveCount(0);

  await page.goto(`/iep/ieps/${iepId}`);
  await page.getByRole('button', { name: 'Reopen this IEP' }).click();
  await openedDialog(page);
  const dialog = page.locator('app-reopen-dialog');
  await expect(dialog).toContainText('stays rejected');
  const send = dialog.getByRole('button', { name: 'Reopen', exact: true });
  await send.click();
  await expect(dialog.getByText('This field is required.')).toHaveCount(2);
  await expectNoViolations(page, 'reopen dialog');
  await dialog.locator('#reopen-reason').fill('Completed by mistake');
  const endDate = dayFromNow(90);
  await fillDate(dialog.locator('#reopen-end-date'), endDate);
  await send.click();
  await expect(dialog).toHaveCount(0);

  const facts = page.locator('.facts');
  await expect(facts.locator('app-iep-status')).toHaveText('Active');
  await expect(facts).toContainText(shown(endDate));
  await expect(page.getByRole('heading', { name: 'About this IEP' })).toBeFocused();
  await expect(page.locator('app-end-card section')).toHaveCount(0);
  const history = page.locator('app-history-card');
  await expect(history).toContainText('IEP reopened');
  await expect(history).toContainText('Completed by mistake');

  await theirs.context().close();
});

test('a Supervisor deletes a Draft with a reason, and has a new one made from the empty list', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const { theirs, studentId, iepId } = await startedDraft(
    { page, request, browser },
    { about: 'IepDelete', email: 'iep-delete', discipline: 'ID', service: 'E2EIEDA' },
  );

  await page.goto(`/iep/ieps/${iepId}`);
  await fromMenu(page, 'End or delete this draft', 'Delete this draft');
  await openedDialog(page);
  const dialog = page.locator('app-delete-dialog');
  await expect(dialog).toContainText('made by mistake');
  await expect(dialog).toContainText("nothing about the student's health");
  const send = dialog.getByRole('button', { name: 'Delete the draft' });
  await send.click();
  await expect(dialog).toContainText('This field is required.');
  await expectNoViolations(page, 'delete dialog');
  await dialog.locator('#delete-reason').fill('Made for the wrong student');
  await send.click();

  await expect(page).toHaveURL(`/iep/students/${studentId}`);
  await expect(page.locator('.card')).toContainText('This student has no IEP yet.');
  await page.getByRole('button', { name: 'Make a new draft' }).click();
  const question = page.getByRole('dialog');
  await expectNoViolations(page, 'question about a new Draft after a deletion');
  await question.getByRole('button', { name: 'Make the draft' }).click();
  await expect(page.getByRole('button', { name: 'Start the IEP' })).toBeVisible();
  expect(new URL(page.url()).pathname).not.toBe(`/iep/ieps/${iepId}`);

  await page.goto(`/iep/students/${studentId}`);
  await expect(page.locator('app-iep-status')).toHaveText(['Draft']);

  await theirs.context().close();
});
