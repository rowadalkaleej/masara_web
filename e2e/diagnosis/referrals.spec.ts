import { AHMED, ApiAs, MOHAMED, expect, run, signIn, switchBranch, test } from '../support';

/**
 * Referral (masara_docs#70), the sender's side. Mohamed, a Specialist in Riyadh, may send a referral, but is not a
 * Supervisor and so cannot decide it. Ahmed, an administrator, registers the student and may not refer: that permission
 * is not for administrators. The helpers know no Supervisor who can sign in; the unit tests cover the Supervisor's
 * screens. Every name and number here is made up.
 */

/** An applicant of the Riyadh branch. */
async function applicant(api: ApiAs): Promise<string> {
  const branchId = await api.branchId('RUH');
  const nationalities = await api.get<{ id: string; code: string }[]>(
    '/api/v1/students/lists/nationalities',
  );
  const student = await api.post<{ id: string }>('/api/v1/students', {
    branchId,
    student: {
      nameAr: { first: 'طالب', father: 'تجريبي', grandfather: null, family: `الإحالة ${run}` },
      nameEn: { first: 'Student', father: 'Test', grandfather: null, family: `Referral ${run}` },
      gender: 'Male',
      nationalityId: nationalities.find((n) => n.code === 'SA')!.id,
      idType: 'NationalId',
      idNumber: `2${String(Date.now() % 1_000_000_000).padStart(9, '0')}`,
      dateOfBirth: '2016-03-10',
      primaryLanguage: 'Arabic',
    },
  });
  return student.id;
}

test('a referral is sent from the student file and followed in "My referrals"', async ({
  page,
  request,
}) => {
  const studentId = await applicant(await ApiAs.signIn(request, AHMED));
  const report = `Observed in class ${run}`;
  await signIn(page, MOHAMED);
  await switchBranch(page, /Riyadh/);
  await page.goto(`/students/${studentId}`);
  await page.getByRole('button', { name: 'Refer', exact: true }).click();

  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Send referral' }).click();
  await expect(dialog.getByText('This field is required.')).toBeVisible();
  await dialog.locator('#referral-report').fill(report);
  await dialog.getByRole('button', { name: 'Send referral' }).click();

  await expect(page).toHaveURL(/\/diagnosis\/referrals\/[^/]+$/);
  await expect(page.getByText(report)).toBeVisible();
  await expect(page.locator('app-referral-state')).toHaveText('Submitted');
  await expect(page.getByRole('button', { name: 'Accept', exact: true })).toHaveCount(0);
  const referralPath = new URL(page.url()).pathname;

  await page.goto('/diagnosis/referrals/mine');
  await expect(page.locator(`a[href="${referralPath}"]`)).toBeVisible();
});

test('an administrator is not offered to refer a student', async ({ page, request }) => {
  const studentId = await applicant(await ApiAs.signIn(request, AHMED));
  await signIn(page, AHMED);
  await page.goto(`/students/${studentId}`);
  // The status button is in the same row, so the row is complete when it shows.
  await expect(page.getByRole('button', { name: 'Change status', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Refer', exact: true })).toHaveCount(0);
});
