import {
  AHMED,
  ApiAs,
  SARA,
  asHeadSupervisor,
  choose,
  expect,
  expectNoViolations,
  newSession,
  openedDialog,
  run,
  signIn,
  switchBranch,
  test,
  uniqueEmail,
} from './support';

const PASSWORD = 'Appointed#2026-pass';
const REASON = `The branch has a Supervisor ${run}`;

/**
 * An appointment waits for the Branch Manager. A new Head Supervisor appoints a teacher of Jeddah as Supervisor in Riyadh, where Sara
 * is the Branch Manager. She declines it, and approves the second one. Every name is made up.
 */
test('a Supervisor works in the branch once its Branch Manager approves the appointment', async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(180_000);
  const ahmed = await ApiAs.signIn(request, AHMED);
  const name = `Appointed ${run}`;
  const email = uniqueEmail('appointed');
  const teacher = { roleId: await ahmed.roleId('teacher'), branchId: await ahmed.branchId('JED') };
  const { id, temporaryPassword } = await ahmed.createUser(name, email, [teacher]);
  await ApiAs.replaceTemporaryPassword(request, email, temporaryPassword, PASSWORD);

  // Signed in from before the first appointment to the end.
  const theirs = await newSession(browser);
  await signIn(theirs, email, PASSWORD);
  await expect(theirs.locator('app-home-queue')).toBeVisible();

  await asHeadSupervisor(page, request, 'appoints');
  const waiting = page.locator('app-user-access .waiting');
  const appoint = async () => {
    await page.goto(`/identity/users/${id}`);
    await choose(page.getByRole('combobox', { name: 'Role' }), /^Special Education Supervisor/);
    await choose(page.getByRole('combobox', { name: 'Branch' }), /^Riyadh Branch/);
    await page.getByRole('button', { name: 'Assign', exact: true }).click();
    await expect(page.getByText('The appointment now waits for the Branch Manager.')).toBeVisible();
    await expect(waiting).toContainText('Waiting for the Branch Manager');
    await expect(waiting).toContainText('Appointed by');
  };

  const sara = await newSession(browser);
  await signIn(sara, SARA);
  const row = sara.getByRole('row').filter({ hasText: name });
  const toList = async () => {
    await sara.goto('/home');
    await sara
      .locator('app-task-row')
      .filter({ hasText: 'Appointment of a Supervisor to decide' })
      .getByRole('link')
      .click();
    await expect(sara).toHaveURL('/identity/supervisor-appointments');
    await expect(row).toContainText('Riyadh');
  };

  await test.step('the Branch Manager declines it, with a reason', async () => {
    await appoint();
    await expectNoViolations(page, 'the roles of a user whose appointment waits');
    await toList();
    await expectNoViolations(sara, 'the waiting appointments');
    await row.getByRole('button', { name: `Decline the appointment of ${name}` }).click();
    const dialog = await openedDialog(sara);
    await expect(dialog).toContainText(name);
    await dialog.getByRole('button', { name: 'Decline', exact: true }).click();
    await expect(dialog.getByText('This field is required')).toBeVisible();
    await expectNoViolations(sara, 'the reason of a decline');
    await dialog.getByRole('textbox', { name: 'Reason' }).fill(REASON);
    await dialog.getByRole('button', { name: 'Decline', exact: true }).click();
    await expect(sara.getByText('The appointment was declined.')).toBeVisible();
    await expect(row).toHaveCount(0);
  });

  await test.step('the Head Supervisor is told why, and appoints again', async () => {
    const told = page.locator('button.item').filter({ hasText: REASON });
    // The API sends it a moment later.
    await expect(async () => {
      await page.goto('/notifications');
      await expect(told).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 60_000 });
    await told.click();
    await expect(page).toHaveURL(`/identity/users/${id}`);
    await expect(page.locator('app-user-access .assignments')).toContainText('Teacher');
    await expect(waiting).toHaveCount(0);
    await appoint();
  });

  await test.step('the Branch Manager approves it, and the Supervisor works there without signing in again', async () => {
    await theirs.reload();
    await expect(theirs.locator('app-home-queue')).toBeVisible();
    await expect(theirs.locator('app-overview')).toHaveCount(0);

    await toList();
    await row.getByRole('button', { name: `Approve the appointment of ${name}` }).click();
    await expect(sara.getByText('The appointment was approved.')).toBeVisible();
    await expect(row).toHaveCount(0);

    await theirs.reload();
    await switchBranch(theirs, /Riyadh Branch/);
    await theirs.goto('/home');
    await expect(theirs.locator('app-overview')).toBeVisible();
    await page.goto(`/identity/users/${id}`);
    await expect(page.locator('app-user-access .assignments').first()).toBeVisible();
    await expect(waiting).toHaveCount(0);
  });

  for (const one of [sara, theirs]) await one.context().close();
});
