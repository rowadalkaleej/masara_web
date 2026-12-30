import {
  AHMED,
  ApiAs,
  RAW,
  applicant,
  code,
  expect,
  openYear,
  run,
  signIn,
  test,
  uniqueEmail,
} from './support';

// The whole audit log is for the organization. In a branch, its records each have a history of their own.
test('a Branch Manager reads the history of a student and of a group of their branch', async ({
  page,
  request,
}) => {
  const ahmed = await ApiAs.signIn(request, AHMED);
  const branchId = await ahmed.branchId('RUH');
  const studentId = await applicant(ahmed, 'BranchHistory');
  const year = await openYear(ahmed);
  const group = await ahmed.post<{ id: string }>(`/api/v1/education/branches/${branchId}/groups`, {
    ...{ academicYearId: year.id, code: code('BH'), capacity: 12 },
    ...{ nameAr: `فصل السجل ${run}`, nameEn: `History class ${run}` },
  });
  const email = uniqueEmail('branch-history');
  const password = 'Manager#2026-pass';
  const { temporaryPassword } = await ahmed.createUser(`Manager ${run}`, email, [
    { roleId: await ahmed.roleId('branch_manager'), branchId },
  ]);
  await ApiAs.replaceTemporaryPassword(request, email, temporaryPassword, password);
  await signIn(page, email, password);

  await page.goto(`/students/${studentId}`);
  await page.getByRole('tab', { name: 'Personal' }).click();
  const personal = page.locator('app-file-personal');
  await personal.getByRole('button', { name: 'Edit' }).click();
  await personal.getByLabel('City of birth').fill('Jubail');
  await personal.getByRole('button', { name: 'Save' }).click();
  await expect(personal.locator('dl > div').filter({ hasText: 'City of birth' })).toContainText(
    'Jubail',
  );
  await page.getByRole('tab', { name: 'History', exact: true }).click();
  const rows = page.locator('app-audit-table tbody tr');
  // Their own change first, and in the end what Ahmed did, whose account they cannot open.
  await expect(rows.first()).toContainText('Jubail');
  await expect(rows.first()).toContainText(email);
  await expect(rows.last()).toContainText('Created');
  await expect(rows.last()).toContainText('Name not available');
  await expect(page.locator('app-audit-table')).not.toContainText(AHMED);
  await expect(page.locator('app-audit-table')).not.toContainText(RAW);

  await page.goto(`/education/groups/${group.id}`);
  const history = page.locator('app-audit-table');
  await expect(history).toContainText(year.nameEn);
  await expect(history).toContainText('Planned');
  await expect(history).toContainText('Name not available');
  await expect(history).not.toContainText(AHMED);
  await expect(history).not.toContainText(RAW);
});
