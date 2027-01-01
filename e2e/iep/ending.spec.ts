import { Page } from '@playwright/test';
import {
  ApiAs,
  MOHAMED,
  chooseMore,
  dayFromNow,
  expect,
  expectNoViolations,
  fillDate,
  openMore,
  openedDialog,
  run,
  test,
} from '../support';
import {
  activate,
  cancelIep,
  complete,
  shown,
  startedDraft,
  writeApproved,
  writePending,
} from './iep-support';

/**
 * The page of an IEP that ended has nothing that changes it, but for what the guardian sees. Only older lines of the history, who
 * printed it, and its sessions of another week or without a day can be asked for. A Supervisor can reopen one that was Active, and
 * make a report about it. On a phone the menu of the title bar is still there, with the way to print it alone.
 */
async function expectReadOnly(
  page: Page,
  { canReopen, onPhone = false }: { canReopen: boolean; onPhone?: boolean },
) {
  const plan = page.locator('app-iep-page');
  await expect(plan.locator('app-history-card li').first()).toBeVisible();
  const rest = page.locator(
    'app-iep-page button:not(app-guardian-view-card button):not(app-history-card button):not(app-sessions-card button):not(app-section-list nav button)',
  );
  await expect(rest).toHaveText([
    ...(onPhone ? ['More'] : []),
    ...(canReopen ? ['Reopen this IEP', 'Create a report'] : []),
  ]);
  if (onPhone) {
    await expect((await openMore(page)).getByRole('menuitem')).toHaveText(['Print']);
    await page.keyboard.press('Escape');
  }
  const log = plan.locator('app-history-card').getByRole('button');
  await expect(
    log.filter({ hasNotText: /^\s*(Show older changes|Who printed it)\s*$/ }),
  ).toHaveCount(0);
  const sessions = plan.locator('app-sessions-card').getByRole('button');
  await expect(
    sessions.filter({
      hasNotText: /^\s*(Previous week|This week|Next week|\d+ of \d+ without a day\b.*)\s*$/,
    }),
  ).toHaveCount(0);
  await expect(plan.locator('form, input, textarea, mat-select')).toHaveCount(0);
  await expect(plan.getByRole('link', { name: /^Change the age range/ })).toHaveCount(0);
}

/** The end of an IEP (masara_docs#83). Every name and number here is made up. */
test('a Supervisor cannot complete an IEP while an objective waits, is led to it, decides, completes the IEP and is offered a re-diagnosis; then nobody can change it', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const { head, theirs, studentId, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'IepCompletion', email: 'iep-completion', discipline: 'IX', service: 'E2EIEXA' },
  );
  await activate(head, iepId, { providerId: specialistId, serviceId: service.id });
  const words = `Asks for help ${run}`;
  await writePending(head, await ApiAs.signIn(request, MOHAMED), iepId, words);

  await page.goto(`/iep/ieps/${iepId}`);
  const plan = page.locator('app-iep-plan');
  await expect(plan.locator('.facts app-iep-status')).toHaveText('Active');
  // The end is far away, so nothing is said about it.
  await expect(plan.locator('app-end-card section')).toHaveCount(0);

  await chooseMore(page, 'End as completed');
  const dialog = page.locator('app-complete-dialog');
  await expect(dialog).toContainText('everyone can only read it');
  const send = dialog.getByRole('button', { name: 'End as completed' });
  await expect(send).toBeDisabled();
  await expect(dialog).toContainText('while something waits for a Supervisor');
  await expectNoViolations(page, 'completion that is held back');
  await dialog.getByRole('button', { name: words }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { name: words })).toBeFocused();

  const objective = plan.locator('app-objective-item').filter({ hasText: words });
  await objective.getByRole('button', { name: 'Approve' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(objective).toContainText('Own words, approved for this IEP');

  await chooseMore(page, 'End as completed');
  await expect(send).toBeEnabled();
  await send.click();

  // The offer comes by itself, and nothing else does.
  const offer = page.getByRole('dialog').filter({ hasText: 'Start a re-diagnosis too?' });
  await expect(offer.getByRole('button', { name: 'Not now' })).toBeVisible();
  await expectNoViolations(page, 'offer of a re-diagnosis');
  await offer.getByRole('button', { name: 'Start a re-diagnosis' }).click();
  const start = page.locator('app-start-re-diagnosis-dialog');
  await expect(start).toContainText('Copied from:');
  await start.getByRole('button', { name: 'Cancel' }).click();
  await expect(start).toHaveCount(0);
  const diagnoses = await head.get<unknown[]>(
    `/api/v1/diagnosis/students/${studentId}/educational-diagnoses`,
  );
  expect(diagnoses).toHaveLength(1);

  const end = plan.locator('app-end-card');
  await expect(end).toContainText('This IEP is completed');
  await expect(end).toContainText('Head Supervisor');
  await expect(plan.locator('app-history-card')).toContainText('IEP completed');
  await expectReadOnly(page, { canReopen: true });
  await expectNoViolations(page, 'Completed IEP');

  // Nor can the specialist on the care team.
  await theirs.goto(`/iep/ieps/${iepId}`);
  await expect(theirs.locator('app-end-card')).toContainText('This IEP is completed');
  await expectReadOnly(theirs, { canReopen: false });
  await expectNoViolations(theirs, 'Completed IEP as a specialist');

  await theirs.context().close();
});

test('a Supervisor cancels a Draft with a reason, and has a new one made from the list of IEPs', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const { head, theirs, studentId, iepId } = await startedDraft(
    { page, request, browser },
    { about: 'IepCancel', email: 'iep-cancel', discipline: 'IY', service: 'E2EIEYA' },
  );

  // On a phone: two presses and a dialog, and no button that says only "Cancel".
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/iep/ieps/${iepId}`);
  await chooseMore(page, 'End as cancelled');
  await openedDialog(page);
  const dialog = page.locator('app-cancel-dialog');
  await expect(dialog.getByRole('button', { name: 'Keep the IEP as it is' })).toBeInViewport();
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0);
  const send = dialog.getByRole('button', { name: 'End as cancelled' });
  await send.click();
  await expect(dialog).toContainText('This field is required.');
  await dialog.locator('#cancel-reason').fill('For the wrong student');
  await expect(send).toBeInViewport();
  await expectNoViolations(page, 'cancel dialog on a phone');
  await send.click();
  await expect(dialog).toHaveCount(0);

  const end = page.locator('app-end-card');
  await expect(end).toContainText('This IEP is cancelled');
  await expect(end).toContainText('For the wrong student');
  await expect(page.getByRole('heading', { name: 'This IEP is cancelled' })).toBeFocused();
  await expectReadOnly(page, { canReopen: false, onPhone: true });
  await expectNoViolations(page, 'Cancelled IEP on a phone');
  await page.setViewportSize(size);

  await end.getByRole('link', { name: 'All IEPs of the student' }).click();
  await expect(page).toHaveURL(`/iep/students/${studentId}`);
  await expect(page.locator('app-iep-status')).toHaveText('Cancelled');
  await page.getByRole('button', { name: 'Make a new draft' }).click();
  const question = page.getByRole('dialog');
  await expect(question).toContainText('latest approved educational diagnosis');
  await expectNoViolations(page, 'question about a new Draft');
  await question.getByRole('button', { name: 'Make the draft' }).click();

  // The new one opens on its first screen, where a Draft can be ended too.
  await expect(page.getByRole('button', { name: 'Start the IEP' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'End or delete this draft' })).toBeVisible();
  const newId = new URL(page.url()).pathname.split('/').pop()!;
  expect(newId).not.toBe(iepId);

  await page.goto(`/iep/students/${studentId}`);
  await expect(page.locator('app-iep-status')).toHaveText(['Draft', 'Cancelled']);
  await expect(page.getByRole('button', { name: 'Make a new draft' })).toHaveCount(0);

  // Another one can be made only from the newest.
  await cancelIep(head, newId);
  await page.reload();
  await expect(page.locator('app-iep-status')).toHaveText(['Cancelled', 'Cancelled']);
  await expect(page.getByRole('button', { name: 'Make a new draft' })).toHaveCount(1);

  await theirs.context().close();
});

test('everyone who reads an IEP sees how many days are left and what is unfinished, until a Supervisor extends the end date', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const { head, theirs, studentId, iepId, service, specialistId } = await startedDraft(
    { page, request, browser },
    { about: 'IepExtend', email: 'iep-extend', discipline: 'IZ', service: 'E2EIEZA' },
  );
  const words = `Tidies the desk ${run}`;
  await writeApproved(head, iepId, words);
  // The standard template gives notice 14 days before the end.
  const endDate = dayFromNow(5);
  await activate(head, iepId, { providerId: specialistId, serviceId: service.id, endDate });

  await theirs.goto(`/iep/ieps/${iepId}`);
  const theirEnd = theirs.locator('app-end-card');
  await expect(theirEnd.getByRole('heading', { name: 'Ends in 5 days' })).toBeVisible();
  await expect(theirEnd).toContainText('completed by itself on');
  await expect(
    theirs.locator('app-page-header').getByRole('button', { name: /^(More|End or extend)$/ }),
  ).toHaveCount(0);
  await expectNoViolations(theirs, 'IEP near its end as a specialist');

  await page.goto(`/iep/ieps/${iepId}`);
  const plan = page.locator('app-iep-plan');
  const end = plan.locator('app-end-card');
  await expect(end.getByRole('heading', { name: 'Ends in 5 days' })).toBeVisible();
  await end.getByRole('button', { name: words }).click();
  await expect(page.getByRole('heading', { name: words })).toBeFocused();

  await chooseMore(page, 'Change the end date');
  await openedDialog(page);
  const dialog = page.locator('app-extend-dialog');
  await expect(dialog).toContainText(shown(endDate));
  await fillDate(dialog.locator('#new-end-date'), dayFromNow(-1));
  const send = dialog.getByRole('button', { name: 'Save', exact: true });
  await send.click();
  await expect(dialog).toContainText('Choose today or a later day');
  await expectNoViolations(page, 'form to change the end date');

  // An earlier day is asked about first.
  await fillDate(dialog.locator('#new-end-date'), dayFromNow(4));
  await send.click();
  await page.getByRole('button', { name: 'Keep the end date' }).click();
  await expect(plan.locator('.facts')).toContainText(shown(endDate));
  const later = dayFromNow(60);
  await fillDate(dialog.locator('#new-end-date'), later);
  await send.click();
  await expect(dialog).toHaveCount(0);
  await expect(plan.locator('.facts')).toContainText(shown(later));
  await expect(end.locator('section')).toHaveCount(0);
  await expect(plan.locator('app-history-card')).toContainText('End date changed');

  await theirs.reload();
  await expect(theirs.locator('.facts')).toContainText(shown(later));
  await expect(theirEnd.locator('section')).toHaveCount(0);

  await complete(head, iepId);
  await page.goto(`/iep/students/${studentId}`);
  await expect(page.locator('app-iep-status')).toHaveText('Completed');
  await expect(page.getByRole('button', { name: 'Make a new draft' })).toHaveCount(0);

  await theirs.context().close();
});
