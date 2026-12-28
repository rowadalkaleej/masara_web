import { Page } from '@playwright/test';
import {
  AHMED,
  ApiAs,
  applicant,
  choose,
  expect,
  expectNoViolations,
  signIn,
  test,
  uniqueEmail,
} from './support';

const STUDENTS = '/api/v1/students';

/** A student of this run who left today, so their medical records are kept for years. */
async function studentWhoLeft(api: ApiAs, about: string): Promise<{ id: string; name: string }> {
  const id = await applicant(api, about);
  await api.send('put', `${STUDENTS}/${id}/status`, { status: 'Withdrawn' });
  const { fullNameEn } = await api.get<{ fullNameEn: string }>(`${STUDENTS}/${id}`);
  return { id, name: fullNameEn };
}

/** The request of this student in the list, which other specs fill too. */
const rowOf = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name });

test('a request is recorded, approved, and names who received the data until it is done', async ({
  page,
  request,
}) => {
  const student = await studentWhoLeft(await ApiAs.signIn(request, AHMED), 'Erasure');
  await signIn(page, AHMED);

  await page.goto(`/students/${student.id}`);
  await page.getByRole('button', { name: 'Record a request for erasure' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Somebody who was a guardian' }).check();
  await dialog.locator('#erasure-name').fill('Noura Test');
  await dialog.locator('#erasure-relation').fill('Aunt');
  await dialog.locator('#erasure-contact').fill(uniqueEmail('erasure', 'parents.test'));
  await expectNoViolations(page, 'record a request');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByRole('link', { name: 'Request for erasure is open' }).click();
  await expect(page).toHaveURL(/\/students\/erasure$/);
  const row = rowOf(page, student.name);
  await expect(row).toContainText('Noura Test');
  await expect(row).toContainText('Days left: 30');
  await expectNoViolations(page, 'requests for erasure');

  await row.getByRole('button', { name: `Approve the request for ${student.name}` }).click();
  await expect(dialog).toHaveAccessibleDescription(new RegExp(student.name));
  await expect(dialog.locator('.goes')).toContainText('Rest of the file');
  await expect(dialog.locator('.stays')).toContainText('Medical records');
  await expect(dialog.locator('.stays')).toContainText('because the law sets a period');
  await expect(dialog.getByRole('radio', { checked: true })).toHaveCount(0);
  await dialog.getByRole('radio', { name: 'No, the system sends nothing' }).check();
  await expect(dialog).toContainText('The rule asks the school to tell the person');
  await dialog.locator('#approve-name').fill(student.name);
  await expectNoViolations(page, 'approve a request');
  await dialog.getByRole('button', { name: 'Erase the data' }).click();
  await expect(dialog).toHaveCount(0);

  const recipients = page.getByRole('region', { name: 'Who received the data' });
  await expect(recipients).toContainText(student.name);
  await page.getByRole('link', { name: 'Register a student' }).click();
  await dialog.getByRole('button', { name: 'Stay' }).click();
  await expect(recipients).toBeVisible();
  await recipients.getByRole('button', { name: 'I am done with these names' }).click();
  await expect(recipients).toHaveCount(0);

  await choose(page.locator('#erasure-show'), 'Decided');
  const decided = rowOf(page, student.name);
  await expect(decided).toContainText('Approved');
  await expect(decided).toContainText('The system did not tell the person');
  await expect(decided).not.toContainText('Noura Test');
});

test('a hold stops the approval until it is lifted', async ({ page, request }) => {
  const api = await ApiAs.signIn(request, AHMED);
  const student = await studentWhoLeft(api, 'Hold');
  await api.post(`${STUDENTS}/${student.id}/erasure-requests`, {
    askedBy: 'FormerGuardian',
    name: 'Noura Test',
    relation: 'Aunt',
  });
  await signIn(page, AHMED);

  await page.goto(`/students/${student.id}`);
  await page.getByRole('button', { name: 'Put on hold' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Open court case' }).check();
  await expectNoViolations(page, 'place a hold');
  await dialog.getByRole('button', { name: 'Put on hold' }).click();
  await expect(page.getByText('On hold: Open court case')).toBeVisible();

  await page.goto('/students/erasure');
  await rowOf(page, student.name).getByRole('button', { name: 'Approve' }).click();
  await expect(dialog).toContainText('The student is on hold');
  await expect(dialog.getByRole('button', { name: 'Erase the data' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  await page.getByRole('tab', { name: 'Holds' }).click();
  await rowOf(page, student.name).getByRole('button', { name: 'Lift the hold' }).click();
  await dialog.getByRole('button', { name: 'Lift the hold' }).click();
  await expect(rowOf(page, student.name)).toHaveCount(0);

  await page.getByRole('tab', { name: 'Requests' }).click();
  await rowOf(page, student.name).getByRole('button', { name: 'Approve' }).click();
  await expect(dialog.getByRole('button', { name: 'Erase the data' })).toBeVisible();
});

// A period takes a year at least, so nobody of a new database is on the list: its answers are simulated.
test('the list of ended periods erases one student after the other and says who was refused', async ({
  page,
}) => {
  const student = (n: number) => ({
    studentId: `00000000-0000-0000-0000-00000000000${n}`,
    nameAr: `طالب ${n}`,
    nameEn: `Former student ${n}`,
    studentNumber: `RA-${n}`,
    branchId: '00000000-0000-0000-0000-000000000000',
    status: 'Withdrawn',
    leftOn: '2021-06-30',
    period: 'Rest',
    endedOn: '2026-06-30',
    parts: ['Rest'],
    hasOpenRequest: false,
  });
  let ended = [student(1), student(2)];
  await page.route(`**${STUDENTS}/ended-periods`, (route) =>
    route.fulfill({ json: { ended, onHold: [], withoutDay: [student(3)] } }),
  );
  await page.route(`**${STUDENTS}/*/erase`, (route) => {
    if (route.request().url().includes(student(2).studentId)) {
      return route.fulfill({
        status: 409,
        contentType: 'application/problem+json',
        json: { status: 409, title: '', code: 'students.erasure.on_hold' },
      });
    }
    ended = [student(2)];
    return route.fulfill({
      json: {
        studentId: student(1).studentId,
        parts: ['Rest'],
        erasedAt: new Date().toISOString(),
        medicalKeptUntil: '2031-06-30',
        backupExpiresOn: '2027-06-30',
        recipients: [{ kind: 'OutsideCentre', name: 'Hope Centre' }],
      },
    });
  });
  await signIn(page, AHMED);
  await page.goto('/students/erasure?tab=ended');
  await expect(page.getByText('Former student 3')).toBeVisible();
  await expectNoViolations(page, 'ended periods');

  await page.getByRole('checkbox', { name: 'Select all' }).check();
  await page.getByRole('button', { name: 'Erase the selected: 2' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Former student 1');
  await expect(dialog).toContainText('Former student 2');
  await dialog.locator('#erase-confirm').fill('2');
  await dialog.getByRole('button', { name: 'Erase the data' }).click();

  await expect(page.getByText('Students done: 2 of 2')).toBeVisible();
  await expect(page.locator('.refused')).toContainText('Former student 2');
  await expect(page.locator('.refused')).toContainText('on hold');
  await expect(page.getByRole('region', { name: 'Who received the data' })).toContainText(
    'Hope Centre',
  );
  await expect(rowOf(page, 'Former student 1')).toHaveCount(0);
  await expect(rowOf(page, 'Former student 2')).toBeVisible();
  await expectNoViolations(page, 'ended periods, after erasing');
});
