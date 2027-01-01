import { GUARDIAN_PASSWORD, guardianOf } from './diagnosis/guardian-support';
import {
  AHMED,
  ApiAs,
  SARA,
  applicant,
  chooseMore,
  expect,
  expectNoViolations,
  openMore,
  openedDialog,
  signIn,
  switchBranch,
  test,
} from './support';

const STUDENTS = '/api/v1/students';

test('a student is suspended, the guardian is told only that the access is paused, and lifting ends it', async ({
  page,
  request,
}) => {
  const api = await ApiAs.signIn(request, AHMED);
  const id = await applicant(api, 'Suspension');
  const guardian = await guardianOf(request, api, id, 'suspension', 71);
  await api.send('put', `${STUDENTS}/${id}/status`, { status: 'Active' });
  await signIn(page, AHMED);

  await page.goto(`/students/${id}`);
  await chooseMore(page, 'Suspend');
  const dialog = await openedDialog(page);
  await dialog.locator('#suspension-reason').fill('Waiting for the family');
  await expectNoViolations(page, 'suspend a student');
  await dialog.getByRole('button', { name: 'Suspend', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const notice = page.getByRole('region', { name: /^Suspended: the guardians cannot sign in/ });
  await expect(notice).toContainText('Waiting for the family');
  await expectNoViolations(page, 'a suspended student');

  const refused = await request.post('/api/v1/identity/auth/login/phone', {
    data: { phone: guardian.phone, password: GUARDIAN_PASSWORD },
  });
  expect(refused.status()).toBe(401);
  expect(await refused.json()).toMatchObject({ code: 'auth.guardian_access_paused' });

  await chooseMore(page, 'Lift the suspension');
  await dialog.getByRole('button', { name: 'Lift the suspension' }).click();
  await expect(notice).toHaveCount(0);
  const menu = await openMore(page);
  await expect(menu.getByRole('menuitem', { name: 'Suspend', exact: true })).toBeVisible();
  const allowed = await request.post('/api/v1/identity/auth/login/phone', {
    data: { phone: guardian.phone, password: GUARDIAN_PASSWORD },
  });
  expect(allowed.status()).toBe(200);
});

test('a Branch Manager suspends a student of that branch while working in another one', async ({
  page,
  request,
}) => {
  const api = await ApiAs.signIn(request, AHMED);
  const id = await applicant(api, 'OtherBranch');
  // An active student has one.
  await guardianOf(request, api, id, 'suspension-other', 73);
  await api.send('put', `${STUDENTS}/${id}/status`, { status: 'Active' });
  await signIn(page, SARA);
  // A Teacher there, who may suspend nobody.
  await switchBranch(page, /Jeddah/);

  await page.goto(`/students/${id}`);
  await expect(page.getByRole('tab', { name: 'Relations' })).toBeVisible();
  await chooseMore(page, 'Suspend');
  const dialog = await openedDialog(page);
  await dialog.locator('#suspension-reason').fill('Waiting for the family');
  await dialog.getByRole('button', { name: 'Suspend', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const notice = page.getByRole('region', { name: /^Suspended: the guardians cannot sign in/ });
  await expect(notice).toContainText('Waiting for the family');
  await chooseMore(page, 'Lift the suspension');
  await dialog.getByRole('button', { name: 'Lift the suspension' }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.locator('app-branch-switcher button')).toContainText(/Jeddah/);
});
