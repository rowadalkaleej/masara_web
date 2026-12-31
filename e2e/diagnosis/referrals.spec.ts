import {
  AHMED,
  ApiAs,
  MOHAMED,
  applicant,
  expect,
  openMore,
  run,
  signIn,
  switchBranch,
  test,
} from '../support';

/**
 * Referral (masara_docs#70), the sender's side. Mohamed, a Specialist in Riyadh, may send a referral, but is not a
 * Supervisor and so cannot decide it. Ahmed, an administrator, registers the student and may not refer: that permission
 * is not for administrators. The unit tests cover the Supervisor's screens. Every name and number here is made up.
 */

test('a referral is sent from the student file and followed in "My referrals"', async ({
  page,
  request,
}) => {
  const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'Referral');
  const report = `Observed in class ${run}`;
  await signIn(page, MOHAMED);
  await switchBranch(page, /Riyadh Branch/);
  await page.goto(`/students/${studentId}`);
  await page.getByRole('button', { name: 'Refer', exact: true }).click();

  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Send referral' }).click();
  await expect(dialog.getByText('This field is required.')).toBeVisible();
  await dialog.locator('#referral-report').fill(report);

  // The API does not answer at first. The focus stays on the button, so that the next press sends again.
  const send = dialog.getByRole('button', { name: 'Send referral' });
  const sending = '**/api/v1/diagnosis/referrals';
  let refuse!: () => void;
  const isRefused = new Promise<void>((resolve) => (refuse = resolve));
  await page.route(sending, async (route) => {
    await isRefused;
    await route.fulfill({ status: 503 });
  });
  await send.focus();
  await page.keyboard.press('Enter');
  await expect(send).toHaveAttribute('aria-disabled', 'true');
  await expect(send).toBeFocused();
  refuse();
  await expect(send).not.toHaveAttribute('aria-disabled', 'true');
  await expect(send).toBeFocused();
  await page.unroute(sending);
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(/\/diagnosis\/referrals\/[^/]+$/);
  await expect(page.getByText(report)).toBeVisible();
  await expect(page.locator('app-referral-state')).toHaveText('Submitted');
  await expect(page.getByRole('button', { name: 'Accept', exact: true })).toHaveCount(0);
  const referralPath = new URL(page.url()).pathname;

  await page.goto('/diagnosis/referrals/mine');
  await expect(page.locator(`a[href="${referralPath}"]`)).toBeVisible();
});

test('an administrator is not offered to refer a student', async ({ page, request }) => {
  const studentId = await applicant(await ApiAs.signIn(request, AHMED), 'Referral');
  await signIn(page, AHMED);
  await page.goto(`/students/${studentId}`);
  // The file is complete when its menu has the status.
  const menu = await openMore(page);
  await expect(menu.getByRole('menuitem', { name: 'Change status', exact: true })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Refer', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Refer', exact: true })).toHaveCount(0);
});
