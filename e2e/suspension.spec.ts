import { GUARDIAN_PASSWORD, guardianOf } from './diagnosis/guardian-support';
import { AHMED, ApiAs, applicant, expect, expectNoViolations, signIn, test } from './support';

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
  await page.getByRole('button', { name: 'Suspend', exact: true }).click();
  const dialog = page.getByRole('dialog');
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

  await page.getByRole('button', { name: 'Lift the suspension' }).click();
  await dialog.getByRole('button', { name: 'Lift the suspension' }).click();
  await expect(page.getByRole('button', { name: 'Suspend', exact: true })).toBeVisible();
  await expect(notice).toHaveCount(0);
  const allowed = await request.post('/api/v1/identity/auth/login/phone', {
    data: { phone: guardian.phone, password: GUARDIAN_PASSWORD },
  });
  expect(allowed.status()).toBe(200);
});
