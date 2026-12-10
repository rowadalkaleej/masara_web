import AxeBuilder from '@axe-core/playwright';
import { Page } from '@playwright/test';
import { ApiAs, admin, expect, run, signIn, test } from '../support';

/**
 * Diagnosis plan (implementation.md §5 "Tests"): the diagnosis catalogue editor, a student's diagnosis tab (record,
 * confirm, care team), an evaluation filled, submitted, decided and approved, and axe checks on the editor, the
 * student tab, the workspace and the decision screen in English and Arabic. Every name and number here is made up.
 * Runs as the Platform Administrator, who holds every Diagnosis permission; the per-role rules are API tests.
 */

const DX = '/api/v1/diagnosis';
const EDU = '/api/v1/education';
const STUDENTS = '/api/v1/students';

async function expectNoViolations(page: Page, where: string): Promise<void> {
  // A toast keeps its message hidden from screen readers until it is announced: wait for that first.
  await expect(page.locator('mat-snack-bar-container div[aria-hidden="true"] button')).toHaveCount(
    0,
  );
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const found = results.violations.map(
    (v) =>
      `${where}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(' ')} ${v.nodes[0]?.html.slice(0, 300)}`,
  );
  expect(found, found.join('\n')).toEqual([]);
}

function digits(offset: number): string {
  return String((Date.now() + offset) % 1_000_000_000).padStart(9, '0');
}

async function signInAdmin(page: Page): Promise<void> {
  const a = admin();
  await signIn(page, a.email, a.password);
}

async function adminApi(request: Parameters<typeof ApiAs.signIn>[0]): Promise<ApiAs> {
  const a = admin();
  return ApiAs.signIn(request, a.email, a.password);
}

/** A student enrolled in a new group of the open year in the admin's first active branch. */
let worlds = 0;

async function student(api: ApiAs): Promise<{ id: string; branchId: string }> {
  worlds += 1;
  const tag = `DX${run.toUpperCase()}${worlds}`;
  const branches = await api.get<{ id: string; isActive: boolean }[]>(
    '/api/v1/identity/me/branches',
  );
  const branchId = (branches.find((b) => b.isActive) ?? branches[0]).id;
  const today = new Date();
  const day = (offset: number) =>
    new Date(today.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
  const years = await api.get<{ id: string; status: string }[]>(`${EDU}/academic-years`);
  let yearId = years.find((y) => y.status === 'Active')?.id;
  if (!yearId) {
    yearId = (
      await api.post<{ id: string }>(`${EDU}/academic-years`, {
        nameAr: `عام ${tag}`,
        nameEn: `Year ${tag}`,
        startDate: day(-60),
        endDate: day(240),
      })
    ).id;
    await api.post(`${EDU}/academic-years/${yearId}/terms`, {
      nameAr: `فصل ${tag}`,
      nameEn: `Term ${tag}`,
      startDate: day(-60),
      endDate: day(240),
    });
    await api.post(`${EDU}/academic-years/${yearId}/activate`, {});
  }
  const stage = await api.post<{ id: string }>(`${EDU}/stages`, {
    code: `S-${tag}`,
    nameAr: `مرحلة ${tag}`,
    nameEn: `Stage ${tag}`,
  });
  const grade = await api.post<{ id: string }>(`${EDU}/grades`, {
    code: `G-${tag}`,
    nameAr: `صف ${tag}`,
    nameEn: `Grade ${tag}`,
    parentId: stage.id,
  });
  const group = await api.post<{ id: string }>(`${EDU}/branches/${branchId}/groups`, {
    academicYearId: yearId,
    code: `C-${tag}`,
    nameAr: `فصل ${tag}`,
    nameEn: `Class ${tag}`,
    gradeId: grade.id,
    capacity: 20,
  });
  const nationalities = await api.get<{ id: string; code: string }[]>(
    `${STUDENTS}/lists/nationalities`,
  );
  const created = await api.post<{ id: string }>(STUDENTS, {
    branchId,
    student: {
      nameAr: { first: 'نور', father: 'سعد', grandfather: 'علي', family: `التجريبي ${tag}` },
      nameEn: { first: 'Noor', father: 'Saad', grandfather: 'Ali', family: `Test ${tag}` },
      gender: 'Female',
      nationalityId: nationalities.find((n) => n.code === 'SA')!.id,
      idType: 'NationalId',
      idNumber: `1${digits(11 + worlds * 100)}`,
      dateOfBirth: '2017-05-02',
      primaryLanguage: 'Arabic',
    },
  });
  await api.post(`${STUDENTS}/${created.id}/parents`, {
    parent: {
      email: `dx-mother-${run}-${worlds}@parents.test`,
      phone: `05${digits(12 + worlds * 100).slice(1)}`,
      gender: 'Female',
      nationalId: `1${digits(13 + worlds * 100)}`,
      person: {
        firstNameAr: 'هند',
        fatherNameAr: 'علي',
        familyNameAr: `التجريبي ${tag}`,
        idType: 'NationalId',
      },
    },
    link: { relation: 'Mother', hasAccess: true },
  });
  await api.post(`${STUDENTS}/${created.id}/enrolments`, {
    academicYearId: yearId,
    gradeId: grade.id,
    groupId: group.id,
  });
  return { id: created.id, branchId };
}

test.describe('Diagnosis catalogue', () => {
  test('defines a diagnosis with a scale, a report field and metrics, one shared with another diagnosis', async ({
    page,
    request,
  }) => {
    const api = await adminApi(request);
    const categories = await api.get<{ id: string; code: string }[]>(`${DX}/categories`);
    await signInAdmin(page);

    await page.goto('/diagnosis/diagnoses');
    await expect(page.getByRole('heading', { name: 'Diagnoses' })).toBeVisible();
    await page.getByRole('link', { name: 'Add diagnosis' }).click();
    await page.locator('#dx-code').fill(`E2E-${run}`);
    await page.locator('#dx-nameAr').fill(`تشخيص تجريبي ${run}`);
    await page.locator('#dx-nameEn').fill(`Test diagnosis ${run}`);
    await page.getByLabel('Category').click();
    await page.getByRole('option').first().click();

    await page.getByRole('tab', { name: 'Severity scales' }).click();
    await page.getByRole('button', { name: 'Add scale' }).click();
    await page.locator('#sc-code-0').fill('SEV');
    await page.locator('#sc-ar-0').fill('الشدة');
    await page.locator('#sc-en-0').fill('Severity');
    await page.getByRole('button', { name: 'Add level' }).click();
    const level = page.locator('table.dx tbody tr').first();
    await level.getByLabel('Code').fill('MILD');
    await level.getByLabel('Name (Arabic)').fill('بسيط');
    await level.getByLabel('Name (English)').fill('Mild');

    await page.getByRole('tab', { name: 'Report fields' }).click();
    await page.getByRole('button', { name: 'Add field' }).click();
    await page.locator('#f-code-0').fill('PTA');
    await page.locator('#f-ar-0').fill('متوسط عتبة السمع');
    await page.locator('#f-en-0').fill('Pure-tone average');
    await page.locator('#f-unit-0').fill('dB');
    await page.getByLabel('Per side').last().click();
    await page.getByRole('option', { name: 'Per ear' }).click();
    // The preview shows a right and a left input for a per-ear field.
    await expect(page.locator('#preview-PTA-Right')).toBeVisible();
    await expect(page.locator('#preview-PTA-Left')).toBeVisible();

    await page.getByRole('button', { name: 'Save', exact: true }).first().click();
    await expect(page).toHaveURL(/\/diagnosis\/diagnoses\/[0-9a-f-]{36}$/);

    // Metrics: add two from the bank, one of them already used by a seeded diagnosis.
    await page.getByRole('tab', { name: 'Evaluation metrics' }).click();
    await page.getByRole('button', { name: 'Add from the bank' }).click();
    const bank = page.getByRole('dialog');
    await expect(bank.locator('li mat-checkbox').first()).toBeVisible();
    const shared = bank.locator('li', { hasText: /Used by/ }).first();
    await shared.locator('mat-checkbox').click();
    await bank.locator('li mat-checkbox').nth(5).click();
    await bank.getByRole('button', { name: /^Add \d/ }).click();
    await page.getByRole('button', { name: 'Save metrics' }).click();
    await expect(page.getByText('Saved.').first()).toBeVisible();
    await expect(page.locator('app-dx-metrics-editor tbody tr:not(.heading)')).toHaveCount(2);
    await expect(
      page.getByRole('heading', { name: 'Preview of the evaluation form' }),
    ).toBeVisible();
    expect(categories.length).toBeGreaterThan(0);

    await expectNoViolations(page, 'diagnosis editor (metrics)');
    await page.getByRole('tab', { name: 'Report fields' }).click();
    await expectNoViolations(page, 'diagnosis editor (fields)');
  });

  test('the catalogue screens pass axe in Arabic', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('masara.lang', 'ar'));
    await signInAdmin(page);
    await page.goto('/diagnosis/diagnoses');
    await expect(page.locator('app-data-table tbody tr').first()).toBeVisible();
    await expectNoViolations(page, 'diagnoses list (ar)');
    await page.locator('app-data-table tbody tr a').first().click();
    await expect(page.getByRole('tab').first()).toBeVisible();
    await expectNoViolations(page, 'diagnosis editor (ar)');
    await page.goto('/diagnosis/categories');
    await expect(page.locator('table.dx tbody tr').first()).toBeVisible();
    await expect(page.locator('app-page-header button').first()).not.toHaveText('');
    await expectNoViolations(page, 'categories (ar)');
    await page.goto('/diagnosis/core-metrics');
    await expect(page.locator('app-dx-metrics-editor tbody tr').first()).toBeVisible();
    await expectNoViolations(page, 'core metrics (ar)');
  });
});

test.describe('Student diagnosis and evaluation', () => {
  test('records and confirms a diagnosis, builds a care team, evaluates, decides and approves', async ({
    page,
    request,
  }) => {
    const api = await adminApi(request);
    const s = await student(api);
    await signInAdmin(page);

    // The tab opens from a notification-style link.
    await page.goto(`/students/${s.id}?tab=diagnosis`);
    const tab = page.locator('app-dx-student-tab');
    await expect(tab.getByRole('heading', { name: 'Diagnoses' })).toBeVisible();

    // Record Autism (seeded, active) as under assessment through the stepper.
    await tab.getByRole('button', { name: 'Record diagnosis' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByPlaceholder('Search diagnoses').fill('Autism');
    await dialog
      .getByRole('button', { name: /Autism/ })
      .first()
      .click();
    await dialog.getByLabel('Status').click();
    await page.getByRole('option', { name: 'Under assessment' }).click();
    await dialog.getByRole('button', { name: 'Next' }).first().click();
    await dialog.locator('#rec-on').fill('2026-09-01');
    await dialog.getByLabel('Source type').click();
    await page.getByRole('option', { name: 'Diagnosis centre' }).click();
    await dialog.locator('#rec-srcname').fill('Test centre');
    await dialog.locator('#rec-num').fill(`R-${run}`);
    await dialog.locator('#rec-rdate').fill('2026-09-01');
    await dialog.getByRole('button', { name: 'Next' }).first().click();
    // Required severity scales of the seeded diagnosis: pick the first level of each.
    await expect(dialog.locator('app-report-fields')).toBeVisible();
    await expect(dialog.locator('#rec-num')).toBeHidden();
    const selects = dialog.locator('h4 + .row mat-select').filter({ visible: true });
    const count = await selects.count();
    for (let i = 0; i < count; i++) {
      await selects.nth(i).click();
      await page.getByRole('option').nth(1).click();
    }
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(tab.getByText('Under assessment').first()).toBeVisible();

    // Attach the report (needed to confirm), then verify and confirm, then make it primary.
    await tab.locator('article.record').first().getByRole('button', { name: 'Details' }).click();
    await tab.locator('article.record input[type=file]').setInputFiles({
      name: 'report.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n'),
    });
    await expect(tab.locator('article.record .files li', { hasText: 'report.pdf' })).toBeVisible();
    await tab.locator('article.record').first().getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Verify and confirm' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
    await expect(tab.locator('article.record app-dx-status').first()).toHaveText('Confirmed');
    await tab.locator('article.record').first().getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Make primary' }).click();
    await expect(tab.getByText('Primary').first()).toBeVisible();

    // Care team: the administrator in Special education.
    await tab.getByRole('button', { name: 'Add member' }).click();
    const ct = page.getByRole('dialog');
    await expect(ct.locator('mat-radio-button').first()).toBeVisible();
    await ct.locator('mat-radio-button').first().click();
    await ct.getByRole('combobox', { name: /Discipline/ }).click();
    await page.getByRole('option', { name: 'Special education' }).click();
    await ct.getByRole('button', { name: 'Save' }).click();
    await expect(ct).toHaveCount(0);
    await expect(tab.locator('app-dx-care-team-card tbody tr')).toHaveCount(1);
    // Wait for the dialog's overlay to go and the save toast to show (axe runs once it is announced).
    await expect(page.locator('.cdk-overlay-backdrop')).toHaveCount(0);
    await expect(page.locator('mat-snack-bar-container').first()).toBeVisible();
    await expectNoViolations(page, 'student diagnosis tab');

    // Start the initial evaluation; it opens the workspace.
    await tab.getByRole('button', { name: 'Start evaluation' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Start evaluation' }).click();
    await expect(page).toHaveURL(/\/diagnosis\/evaluations\/[0-9a-f-]{36}$/);
    const evaluationId = page.url().split('/').pop()!;
    await expect(page.getByRole('heading', { name: 'Sections' })).toBeVisible();
    await expectNoViolations(page, 'evaluation workspace');

    // Answer every staff item of every section through the API (the 0–10 picker is covered here), the
    // first item of the open section through the screen, and submit everything.
    const picker = page.locator('app-rating-picker').first();
    await picker.locator('input[type=radio]').nth(8).check({ force: true });
    await expect(picker.locator('.meaning')).toBeVisible();
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByText('Saved.').first()).toBeVisible();

    type Ev = {
      sections: { id: string; status: string }[];
      items: {
        id: string;
        sectionId: string;
        respondent: string;
        unit: string | null;
      }[];
    };
    const ev = await api.get<Ev>(`${DX}/evaluations/${evaluationId}`);
    for (const section of ev.sections) {
      const answers = ev.items
        .filter((i) => i.sectionId === section.id && i.respondent !== 'Parent')
        .map((i, n) =>
          // Every fourth rated item scores 3 (below the default line 7): a weak point.
          i.unit
            ? { itemId: i.id, resultState: 'Scored', score: null, number: 90, note: null }
            : {
                itemId: i.id,
                resultState: 'Scored',
                score: n % 4 === 0 ? 3 : 8,
                number: null,
                note: null,
              },
        );
      await api.send('put', `${DX}/evaluations/${evaluationId}/sections/${section.id}`, {
        answers,
        strengths: 'Good attention',
        weaknesses: null,
      });
      await api.post(`${DX}/evaluations/${evaluationId}/sections/${section.id}/submit`, {});
    }

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Weak points and decisions' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Results by domain' })).toBeVisible();
    await expect(page.locator('app-dx-status').first()).toHaveText('Submitted');
    await page.locator('#ev-summary').fill('Summary for the parents');
    await page.getByLabel('What parents see').click();
    await page.getByRole('option', { name: 'Summary and weak points' }).click();
    await expectNoViolations(page, 'decision screen');
    await page.getByRole('button', { name: 'Approve evaluation' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByText('Evaluation approved.')).toBeVisible();
    await expect(page.locator('app-dx-status').first()).toHaveText('Approved');

    // Back on the tab the evaluation is listed as approved.
    await page.goto(`/students/${s.id}?tab=diagnosis`);
    await expect(
      page.locator('app-dx-evaluations-card tbody tr').first().locator('app-dx-status'),
    ).toHaveText('Approved');
  });

  test('the student tab and the workspace pass axe in Arabic', async ({ page, request }) => {
    const api = await adminApi(request);
    const s = await student(api);
    await page.addInitScript(() => localStorage.setItem('masara.lang', 'ar'));
    await signInAdmin(page);
    await page.goto(`/students/${s.id}?tab=diagnosis`);
    await expect(page.locator('app-dx-care-team-card')).toBeVisible();
    await expectNoViolations(page, 'student tab (ar)');
    const types = await api.get<{ id: string; purpose: string }[]>(
      `${DX}/evaluation-types?includeInactive=false`,
    );
    const initial = types.find((t) => t.purpose === 'Initial')!;
    const started = await api.post<{ id: string }>(`${DX}/students/${s.id}/evaluations`, {
      typeId: initial.id,
    });
    await page.goto(`/diagnosis/evaluations/${started.id}`);
    await expect(page.locator('app-rating-picker').first()).toBeVisible();
    await expectNoViolations(page, 'workspace (ar)');
  });
});

test.describe('Evaluation set-up', () => {
  test('lists disciplines and types, edits a rating meaning, and passes axe', async ({
    page,
    request,
  }) => {
    const api = await adminApi(request);
    await signInAdmin(page);
    await page.goto('/diagnosis/evaluation-setup');
    await expect(page.getByRole('heading', { name: 'Evaluation set-up' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'SPED', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'INITIAL', exact: true })).toBeVisible();

    // Add a discipline through the dialog.
    await page
      .locator('section.card', { hasText: 'Disciplines' })
      .getByRole('button', { name: 'Add' })
      .click();
    const d = page.getByRole('dialog');
    await d.locator('#lk-code').fill(`E2E${run}`.slice(0, 20));
    await d.locator('#lk-ar').fill('تخصص تجريبي');
    await d.locator('#lk-en').fill(`Test discipline ${run}`);
    await d.getByRole('button', { name: 'Save' }).click();
    await expect(d).toHaveCount(0);
    await expect(page.getByRole('cell', { name: `Test discipline ${run}` })).toBeVisible();

    // The meaning of rating 10 is saved.
    const rating = await api.get<{ levels: { value: number; meaningEn: string }[] }>(
      `${DX}/rating`,
    );
    const ten = page.getByLabel('Meaning (English) 10');
    await ten.fill(`${rating.levels.find((l) => l.value === 10)!.meaningEn}`);
    await page
      .locator('section.card', { hasText: 'Rating 0–10' })
      .getByRole('button', { name: 'Save' })
      .click();
    await expect(page.getByText('Saved.').first()).toBeVisible();
    await expectNoViolations(page, 'evaluation set-up');
  });
});
