import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Page } from '@playwright/test';
import { faults } from './design-faults';
import { guardianOf } from './diagnosis/guardian-support';
import {
  AHMED,
  ApiAs,
  EVERY_BROWSER,
  applicant,
  choose,
  dayFromNow,
  expect,
  expectNoViolations,
  fillDate,
  holdRequests,
  openMore,
  openYear,
  openedDialog,
  run,
  signIn,
  test,
  uniqueEmail,
} from './support';

/**
 * Students plan (frontend.md "Tests"): registering a student through the screens, the file's tabs, score entry,
 * the parent's phone sign-in with an SMS code and their area, the notification bell, and axe checks in Arabic and
 * English. Every name and number here is made up.
 *
 * The parent's code is read from the API's console log (plan H1: no SMS provider yet), so the code test needs
 * E2E_API_LOG set to the file the API writes its console output to; it is skipped otherwise.
 */

const STUDENTS = '/api/v1/students';
const EDU = '/api/v1/education';

/** Ten digits of this run, so ID numbers and phones stay unique against the same database. */
function digits(offset: number): string {
  return String((Date.now() + offset) % 1_000_000_000).padStart(9, '0');
}

interface World {
  tag: string;
  branchId: string;
  yearId: string;
  yearName: string;
  termId: string;
  termName: string;
  gradeSubjectId: string;
  groupId: string;
  studentId: string;
  studentNumber: string;
  fatherPhone: string;
}

/**
 * The open year (made when there is none, with one term around today), a grade with one subject and a scale,
 * a group of that grade in Ahmed's branch, and a student with a father who may sign in, enrolled in the group.
 */
async function schoolWorld(api: ApiAs): Promise<World> {
  const tag = run.toUpperCase();
  const branches = await api.get<{ id: string; isActive: boolean }[]>(
    '/api/v1/identity/me/branches',
  );
  const branchId = (branches.find((b) => b.isActive) ?? branches[0]).id;

  const year = await openYear(api);
  const yearId = year.id;
  const now = dayFromNow(0);
  const term = year.terms.find((t) => t.startDate <= now && now <= t.endDate) ?? year.terms[0];

  const stage = await api.post<{ id: string }>(`${EDU}/stages`, {
    code: `SS-${tag}`,
    nameAr: `مرحلة الطلاب ${tag}`,
    nameEn: `Students stage ${tag}`,
  });
  const grade = await api.post<{ id: string }>(`${EDU}/grades`, {
    code: `SG-${tag}`,
    nameAr: `صف الطلاب ${tag}`,
    nameEn: `Students grade ${tag}`,
    parentId: stage.id,
  });
  const subject = await api.post<{ id: string }>(`${EDU}/subjects`, {
    code: `SM-${tag}`,
    nameAr: `رياضيات الطلاب ${tag}`,
    nameEn: `Students math ${tag}`,
  });
  await api.send('put', `${EDU}/grade-subjects/grades/${grade.id}?termId=${term.id}`, [
    { subjectId: subject.id, requirement: 'Mandatory' },
  ]);
  const links = await api.get<{ id: string; gradeId: string; subjectId: string }[]>(
    `${EDU}/grade-subjects?termId=${term.id}`,
  );
  const gradeSubjectId = links.find(
    (l) => l.gradeId === grade.id && l.subjectId === subject.id,
  )!.id;
  await api.send('put', `${EDU}/grade-subjects/${gradeSubjectId}/scale`, {
    maxMark: 100,
    passMark: 50,
    creditHours: 4,
    weight: null,
    resultLayout: null,
    components: [{ id: null, termSequence: 1, nameAr: 'الفصل', nameEn: 'Term', maxMark: 100 }],
  });
  const group = await api.post<{ id: string }>(`${EDU}/branches/${branchId}/groups`, {
    academicYearId: yearId,
    code: `SA-${tag}`,
    nameAr: `فصل الطلاب ${tag}`,
    nameEn: `Students class ${tag}`,
    gradeId: grade.id,
    capacity: 20,
  });

  const nationalities = await api.get<{ id: string; code: string }[]>(
    `${STUDENTS}/lists/nationalities`,
  );
  const saudi = nationalities.find((n) => n.code === 'SA')!.id;
  const idNumber = `2${digits(1)}`;
  const student = await api.post<{ id: string; studentNumber: string }>(STUDENTS, {
    branchId,
    student: {
      nameAr: { first: 'سالم', father: 'خالد', grandfather: 'محمد', family: `التجريبي ${tag}` },
      nameEn: { first: 'Salem', father: 'Khaled', grandfather: 'Mohammed', family: `Test ${tag}` },
      gender: 'Male',
      nationalityId: saudi,
      idType: 'NationalId',
      idNumber,
      dateOfBirth: '2016-03-10',
      primaryLanguage: 'Arabic',
    },
  });
  const fatherPhone = `05${digits(2).slice(1)}`;
  await api.post(`${STUDENTS}/${student.id}/parents`, {
    parent: {
      email: uniqueEmail('father', 'parents.test'),
      phone: fatherPhone,
      gender: 'Male',
      nationalId: `1${digits(3)}`,
      person: {
        firstNameAr: 'خالد',
        fatherNameAr: 'محمد',
        familyNameAr: `التجريبي ${tag}`,
        idType: 'NationalId',
      },
    },
    link: { relation: 'Father', hasAccess: true },
  });
  await api.post(`${STUDENTS}/${student.id}/enrolments`, {
    academicYearId: yearId,
    gradeId: grade.id,
    groupId: group.id,
  });
  return {
    tag,
    branchId,
    yearId,
    yearName: year.nameEn,
    termId: term.id,
    termName: term.nameEn,
    gradeSubjectId,
    groupId: group.id,
    studentId: student.id,
    studentNumber: student.studentNumber,
    fatherPhone,
  };
}

/** The newest one-time code the API wrote to its console for a phone (masked: matched by its last 2 digits). */
async function codeFromLog(phone: string): Promise<string> {
  const file = process.env['E2E_API_LOG']!;
  const tail = phone.slice(-2);
  for (let i = 0; i < 40; i++) {
    const lines = readFileSync(file, 'utf8')
      .split('\n')
      .filter((l) => l.includes('[notifications:console]') && l.includes(`******${tail}`));
    const code = lines.at(-1)?.match(/\b(\d{6})\b/)?.[1];
    if (code) return code;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No code in the API log for …${tail}`);
}

// S-AC-01/02 through the screens: the student, a new father (email and phone required), then register.
test('a student is registered with a new father through the screens', async ({ page }) => {
  const idNumber = `2${digits(10)}`;
  await signIn(page, AHMED);
  await page.goto('/students/new');

  await page.locator('#nameAr-first').fill('فهد');
  await page.locator('#nameAr-father').fill('سعد');
  await page.locator('#nameAr-family').fill(`التجريبي ${run}`);
  await page.locator('#nameEn-first').fill('Fahad');
  await page.locator('#nameEn-family').fill(`Test ${run}`);
  await choose(page.locator('#gender'), /^Male$/);
  await choose(page.locator('#nationalityId'), /Saudi/);
  await page.locator('#idNumber').fill(idNumber);
  await fillDate(page.locator('#dateOfBirth'), '2017-05-01');
  await expectNoViolations(page, 'register: student');
  await page.getByRole('button', { name: 'Next' }).first().click();

  await page.getByRole('button', { name: 'Add parent or guardian' }).click();
  const dialog = await openedDialog(page);
  await expect(dialog.locator('#find-nid')).toBeVisible();
  expect(await faults(page), 'the dialog that looks for a parent').toEqual([]);
  await dialog.getByRole('button', { name: 'New parent' }).click();
  await expect(dialog.locator('#parent-email')).toBeVisible();
  expect(await faults(page), 'the dialog of a new parent').toEqual([]);
  await dialog.locator('#parent-nameAr-first').fill('سعد');
  await dialog.locator('#parent-nameAr-family').fill(`التجريبي ${run}`);
  const parentEmail = uniqueEmail('saad', 'parents.test');
  await dialog.locator('#parent-email').fill(parentEmail);
  await dialog.locator('#parent-phone').fill(`05${digits(11).slice(1)}`);
  await choose(page.locator('#link-relation'), /^Father$/);
  await expectNoViolations(page, 'register: guardian dialog');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  const activeStep = page.getByRole('tabpanel');
  await expect(activeStep.getByText(/سعد/).first()).toBeVisible();

  // Parents → Family → Previous schools → Enrolment → Review.
  for (const step of ['Parents and guardians', 'Family', 'Previous schools', 'Enrolment']) {
    await page.getByRole('tabpanel', { name: step }).getByRole('button', { name: 'Next' }).click();
  }
  await page.getByRole('button', { name: 'Register', exact: true }).click();

  await expect(page).toHaveURL(/\/students\/[0-9a-f-]{36}$/);
  await expect(page.getByText(`RA${idNumber}`).first()).toBeVisible();
  await page.getByRole('tab', { name: 'Family', exact: true }).click();
  await expect(page.getByText(parentEmail).first()).toBeVisible();
});

test('the dates on the ID of a guardian outlive a save that does not touch them', async ({
  page,
  request,
}) => {
  const ahmed = await ApiAs.signIn(request, AHMED);
  const studentId = await applicant(ahmed, 'GuardianDates');
  await guardianOf(request, ahmed, studentId, 'guardian-dates', 410);
  await signIn(page, AHMED);
  await page.goto(`/students/${studentId}`);
  await page.getByRole('tab', { name: 'Family', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const issued = dialog.getByLabel('ID issue date');
  const expires = dialog.getByLabel('ID expiry date');
  const edit = async () => {
    await page.getByRole('button', { name: 'Edit · ' }).click();
    await openedDialog(page, /^Edit · ./);
  };
  const save = async () => {
    const saved = page.waitForResponse(
      (r) => r.request().method() === 'PUT' && r.url().includes('/parents/'),
    );
    await dialog.getByRole('button', { name: 'Save' }).click();
    expect((await saved).status()).toBe(200);
    await expect(dialog).toHaveCount(0);
  };

  await edit();
  await expect(issued).toHaveValue('');
  await fillDate(issued, '2020-03-01');
  await fillDate(expires, '2020-02-29');
  await expires.blur();
  await expect(dialog.getByText(/^Choose .*01\/03\/2020.* or a later date\.$/)).toBeVisible();
  await fillDate(expires, '2030-02-28');
  await expectNoViolations(page, 'dialog of a guardian');
  await save();

  // Without a look at them.
  await edit();
  await dialog.getByLabel('Occupation').fill('Engineer');
  await save();

  await edit();
  await expect(issued).toHaveValue('01/03/2020');
  await expect(expires).toHaveValue('28/02/2030');
});

test('personal data opens as text, and a change is never lost without a word', async ({
  page,
  request,
}) => {
  const id = await applicant(await ApiAs.signIn(request, AHMED), 'FileText');
  await signIn(page, AHMED);
  await page.goto(`/students/${id}`);
  await page.getByRole('tab', { name: 'Personal' }).click();
  const personal = page.locator('app-file-personal');
  const city = personal.locator('dl > div').filter({ hasText: 'City of birth' }).locator('dd');
  await expect(city).toHaveText('—');

  await personal.getByRole('button', { name: 'Edit' }).click();
  await personal.getByLabel('City of birth').fill('Dammam');
  await page.getByRole('link', { name: 'Diagnosis page' }).click();
  const ask = page.getByRole('dialog', { name: 'Leave without saving?' });
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(personal.getByLabel('City of birth')).toHaveValue('Dammam');
  await personal.getByRole('button', { name: 'Cancel' }).click();
  await ask.getByRole('button', { name: 'Leave' }).click();
  await expect(city).toHaveText('—');

  await personal.getByRole('button', { name: 'Edit' }).click();
  await personal.getByLabel('City of birth').fill('Jubail');
  await personal.getByRole('button', { name: 'Save' }).click();
  await expect(city).toHaveText('Jubail');
  await page.reload();
  await page.getByRole('tab', { name: 'Personal' }).click();
  await expect(city).toHaveText('Jubail');
});

test.describe('the student file, scores and the parent area', () => {
  let world: World;

  test.beforeAll(async ({ playwright }) => {
    const request = await playwright.request.newContext({
      baseURL: process.env['E2E_BASE_URL'] ?? 'http://localhost:4200',
    });
    world = await schoolWorld(await ApiAs.signIn(request, AHMED));
  });

  async function openSheet(page: Page): Promise<void> {
    await page.goto('/students/scores');
    await choose(page.locator('mat-select[aria-label="Academic year"]'), world.yearName);
    await choose(page.locator('mat-select[aria-label="Term"]'), world.termName);
    await choose(page.locator('mat-select[aria-label="Group"]'), `Students class ${world.tag}`);
    await choose(
      page.locator('mat-select[aria-label="Subject"]'),
      new RegExp(`Students math ${world.tag}`),
    );
  }

  test(
    'the keyboard goes through the score sheet without a change, and an unsaved mark says what comes first',
    { tag: EVERY_BROWSER },
    async ({ page }) => {
      // A second test beside the one of the sheet, so that there is somewhere to go.
      await page.route(/\/score-sheets\?/, async (route) => {
        const response = await route.fetch();
        const sheet = (await response.json()) as { components: { id: string }[] };
        const second = { ...sheet.components[0], id: randomUUID() };
        await route.fulfill({
          response,
          json: { ...sheet, components: [...sheet.components, second] },
        });
      });
      await signIn(page, AHMED);
      await openSheet(page);
      const cells = page.locator('table input');
      const submit = page.getByRole('button', { name: 'Submit for approval' });
      await cells.first().focus();
      await page.keyboard.press('ArrowRight');
      await expect(cells.nth(1)).toBeFocused();
      await page.keyboard.press('ArrowLeft');
      await expect(cells.first()).toBeFocused();
      await expect(submit).not.toHaveAttribute('aria-disabled', 'true');

      await page.keyboard.type('42');
      await page.keyboard.press('ArrowRight');
      await submit.focus();
      await page.keyboard.press('Enter');
      await expect(submit).toBeFocused();
      await expect(submit).toHaveAttribute('aria-disabled', 'true');
      await expect(submit).toHaveAccessibleDescription('Save your changes first');

      await cells.first().fill('');
      await cells.first().press('ArrowRight');
      await expect(submit).not.toHaveAttribute('aria-disabled', 'true');
    },
  );

  test(
    'the current status stands in the menu with its reason, and is not set again',
    { tag: EVERY_BROWSER },
    async ({ page }) => {
      const changes = await holdRequests(page, /\/students\/[\w-]{36}\/status$/, 'PUT');
      await signIn(page, AHMED);
      await page.goto(`/students/${world.studentId}`);
      await (
        await openMore(page)
      )
        .getByRole('menuitem', { name: 'Change status', exact: true })
        .press('Enter');
      const current = page.getByRole('menuitem', { name: 'Active', exact: true });
      // Its first letters lead there too.
      await page.keyboard.type('act');
      await expect(current).toBeFocused();
      await expect(current).toHaveAttribute('aria-disabled', 'true');
      await expect(current).toHaveAccessibleDescription('This is the current status');
      for (const key of ['Enter', 'Space']) {
        await page.keyboard.press(key);
        await expect(current).toBeFocused();
      }
      // A click as a person makes it: Playwright would wait until the entry can be used.
      await current.click({ force: true });
      await expect(current).toBeVisible();
      await expect(page.locator('mat-tooltip-component')).toHaveText('This is the current status');
      await page.keyboard.press('ArrowDown');
      await expect(current).not.toBeFocused();
      await expect(page.getByRole('menuitem').and(page.locator(':focus'))).toHaveCount(1);
      expect(changes.sent()).toBe(0);
    },
  );

  test(
    'a mark that is typed while the others are saved stays, and is saved next',
    { tag: EVERY_BROWSER },
    async ({ page }) => {
      const saves = await holdRequests(page, /\/score-sheets$/, 'PUT');
      await signIn(page, AHMED);
      await openSheet(page);
      const cell = page.locator('table input').first();
      const save = page.getByRole('button', { name: 'Save', exact: true });
      const submit = page.getByRole('button', { name: 'Submit for approval' });
      await cell.fill('61');
      await save.focus();
      await page.keyboard.press('Enter');
      await expect(save).toHaveAttribute('aria-disabled', 'true');
      await page.keyboard.press('Enter');
      await cell.fill('62');
      await cell.press('Tab');
      saves.release();
      await expect(page.getByText('Scores saved.')).toBeVisible();
      await expect(save).not.toHaveAttribute('aria-disabled', 'true');
      await expect(cell).toHaveValue('62');
      await expect(submit).toHaveAccessibleDescription('Save your changes first');
      expect(saves.sent()).toBe(1);

      await save.click();
      await expect(submit).not.toHaveAttribute('aria-disabled', 'true');
      expect(saves.sent()).toBe(2);
      await openSheet(page);
      await expect(cell).toHaveValue('62');
    },
  );

  // S-AC-05/09: the file's tabs; S15/S16: a mark entered on the sheet is saved and submitted.
  test('the file shows every tab and a mark is entered on the score sheet', async ({ page }) => {
    await signIn(page, AHMED);
    await page.goto(`/students/${world.studentId}`);
    await expect(page.getByText(world.studentNumber).first()).toBeVisible();
    for (const tab of [
      'Personal',
      'Family',
      'Relations',
      'Enrolment',
      'Grades',
      'Previous schools',
    ]) {
      await page.getByRole('tab', { name: tab, exact: true }).click();
      await expectNoViolations(page, `file: ${tab}`);
    }
    await page.getByRole('tab', { name: 'Enrolment', exact: true }).click();
    await expect(page.getByText(`Students class ${world.tag}`).first()).toBeVisible();

    await openSheet(page);
    const cell = page.locator('table input').first();
    await cell.fill('87');
    await cell.press('Tab');
    await expectNoViolations(page, 'score sheet');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Scores saved.')).toBeVisible();
    await page.getByRole('button', { name: 'Submit for approval' }).click();
    await expect(page.getByText('Sent for approval.')).toBeVisible();
  });

  test('a year result is approved and published from the home page, and is gone from it', async ({
    page,
    request,
  }) => {
    const api = await ApiAs.signIn(request, AHMED);
    const enrolments = await api.get<{ id: string }[]>(`${STUDENTS}/${world.studentId}/enrolments`);
    await api.send('put', `${STUDENTS}/enrolments/${enrolments[0].id}/year-result`, {
      conductMark: 90,
      result: 'Passed',
    });

    await signIn(page, AHMED);
    const line = page.locator('app-task-row').filter({
      has: page.locator(`a[href*="year=${world.yearId}&group=${world.groupId}"]`),
    });
    await expect(line).toContainText('Approve year results');
    await expect(line).toContainText(`${world.yearName} · Results: 1`);
    await line.getByRole('link').click();
    await expect(page).toHaveURL(`/students/results?year=${world.yearId}&group=${world.groupId}`);
    const group = page.locator('#results-group');
    await expect(group).toContainText(`Students class ${world.tag} (1 to approve)`);
    await expectNoViolations(page, 'year results of a group');

    const student = page.getByRole('row').filter({ hasText: 'Salem' });
    const open = student.getByRole('button', { name: 'Open' });
    await open.click();
    const dialog = await openedDialog(page);
    await dialog.getByLabel('Conduct').fill('95');
    await dialog.getByRole('button', { name: 'Save' }).click();
    const isSaved = async (of: string) => {
      await expect(dialog.locator('app-status-tag')).toHaveText(of);
      await expect(dialog.getByRole('button', { name: 'Close' })).toBeEnabled();
    };
    await isSaved('Draft');
    await dialog.getByRole('button', { name: 'Approve' }).click();
    await isSaved('Approved');
    await dialog.getByRole('button', { name: 'Publish to parents' }).click();
    await isSaved('Published');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toHaveCount(0);

    // The group stands without a number, and the focus is where the dialog was opened.
    await expect(group).toHaveText(`Students class ${world.tag}`);
    await expect(student.locator('app-status-tag')).toHaveText('Published');
    await expect(open).toBeFocused();
    await page.goto('/home');
    await expect(page.getByRole('heading', { name: 'Needs my action' })).toBeVisible();
    await expect(line).toHaveCount(0);
  });

  // G5: the father signs in with his phone and an SMS code, sees only his child and the bell.
  test('the father signs in with an SMS code and sees his child', async ({ page }) => {
    test.skip(
      !process.env['E2E_API_LOG'],
      'Set E2E_API_LOG to the API console log to read the code.',
    );
    await page.goto('/auth/sign-in');
    await page.getByRole('radio', { name: 'Parents' }).click();
    await page.locator('#phone').fill(world.fatherPhone);
    await page.getByRole('button', { name: 'Sign in with a code by SMS instead' }).click();
    await page.getByRole('button', { name: 'Send code' }).click();
    await expect(page.locator('#code')).toBeVisible();
    await page.locator('#code').fill(await codeFromLog(world.fatherPhone));
    await page.locator('button[type=submit]').click();

    // A parent lands on their home (role dashboards), which lists their children.
    await expect(page).toHaveURL(/\/home$/);
    await expectNoViolations(page, 'parent home');
    expect(await faults(page), 'parent home').toEqual([]);
    await page.goto('/my-children');
    await expect(page.getByText(world.studentNumber)).toBeVisible();
    await expect(page.getByRole('button', { name: /Notifications, \d+ unread/ })).toBeVisible();
    await expectNoViolations(page, 'my children');
    expect(await faults(page), 'my children').toEqual([]);
    await page.getByText(world.studentNumber).click();
    await expect(page).toHaveURL(new RegExp(`/my-children/${world.studentId}$`));
    await expectNoViolations(page, 'my child');
    expect(await faults(page), 'my child').toEqual([]);
    await page.goto('/my-children/contact');
    await expect(page.getByText(world.fatherPhone.slice(-4)).first()).toBeVisible();
    await expectNoViolations(page, 'my contact');
    expect(await faults(page), 'my contact').toEqual([]);
    await page.goto('/notifications');
    // The list comes from the API, not from the page's texts, so texts that come late still fail the check.
    await expect(page.locator('app-my-notifications li').first()).toBeVisible();
    await expectNoViolations(page, 'notifications');
    expect(await faults(page), 'notifications').toEqual([]);
  });
});

test.describe('in Arabic', () => {
  test.use({ language: 'ar' });

  test('the students screens pass axe in Arabic', async ({ page }) => {
    await signIn(page, AHMED);
    for (const path of [
      '/students',
      '/students/new',
      '/students/parents',
      '/students/scores',
      '/students/results',
      '/notifications/templates',
      '/notifications/deliveries',
    ]) {
      await page.goto(path);
      await expect(page.locator('app-page-header h1')).toBeVisible();
      await expectNoViolations(page, `ar ${path}`);
    }
  });
});

test('the students screens pass axe in English', async ({ page }) => {
  await signIn(page, AHMED);
  for (const path of [
    '/students',
    '/students/parents',
    '/students/results',
    '/notifications',
    '/notifications/templates',
    '/notifications/deliveries',
  ]) {
    await page.goto(path);
    await expect(page.locator('app-page-header h1')).toBeVisible();
    await expectNoViolations(page, `en ${path}`);
  }
});
