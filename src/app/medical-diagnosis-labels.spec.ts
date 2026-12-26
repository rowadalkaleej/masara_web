import { TestBed } from '@angular/core/testing';
import { AuthService } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { diagnosisRoutes } from '@modules/diagnosis/diagnosis.routes';
import arRoot from '../../public/i18n/ar.json';
import arDiagnosis from '../../public/i18n/diagnosis/ar.json';
import enDiagnosis from '../../public/i18n/diagnosis/en.json';
import enRoot from '../../public/i18n/en.json';

const arabic = { language: 'ar' as const, translations: { ...arRoot, diagnosis: arDiagnosis } };
const english = { language: 'en' as const, translations: { ...enRoot, diagnosis: enDiagnosis } };

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(diagnosis|definitions|common|validation|status)\.\w|[{}]/;

const PAGE = '/api/v1/diagnosis/students/s1/medical-diagnoses';
const sara = { id: 'u1', fullName: 'سارة', fullNameEn: 'Sara' };
const record = {
  id: 'm1',
  diagnosis: { id: 'd1', code: 'ASD', nameAr: 'التوحد', nameEn: 'Autism' },
  category: { id: 'c1', code: 'NEURO', nameAr: 'نمائي', nameEn: 'Neurodevelopmental' },
  subtype: { code: 'WITH_ID', nameAr: 'مع إعاقة ذهنية', nameEn: 'With ID' },
  severity: 'Profound',
  reportCode: 'F84.0',
  diagnosedOn: '2025-12-01',
  bodyType: 'OutsideKingdom',
  bodyName: 'Clinic',
  professionalName: 'Noura',
  reportNumber: 'R-9',
  reportDate: '2025-12-03',
  recommendations: 'A',
  notes: 'B',
  state: 'Current',
  enteredBy: sara,
  enteredAt: '2026-02-01T08:00:00Z',
  noLongerAppliesBy: null,
  noLongerAppliesAt: null,
  version: 3,
  report: 'Missing',
  reportExpectedOn: '2999-05-06',
  files: [
    'Report',
    'AssessmentReport',
    'ScoreSheet',
    'Audiogram',
    'EyeReport',
    'GeneticTest',
    'Translation',
    'Other',
  ].map((kind) => ({
    id: kind,
    kind,
    fileName: 'scan.pdf',
    contentType: 'application/pdf',
    sizeBytes: 1,
    attachedBy: sara,
    attachedAt: '2026-02-03T08:00:00Z',
  })),
};
const page = {
  student: {
    id: 's1',
    studentNumber: 'RA-1',
    fullNameAr: 'طالب',
    fullNameEn: 'Student',
    status: 'Active',
    branchId: 'b1',
  },
  canEdit: true,
  canAdd: true,
  canOpenFiles: true,
  canAcceptUploads: false,
  facts: {
    noorCategory: 'Noor',
    disabilityCardNumber: '7',
    disabilityCardExpiry: '2027-05-06',
    updatedBy: sara,
    updatedAt: '2026-02-02T08:00:00Z',
    version: 5,
  },
  current: null,
  reDiagnosis: null,
  medicalDiagnoses: [
    {
      ...record,
      id: 'm2',
      state: 'NoLongerApplies',
      noLongerAppliesBy: sara,
      report: 'NotRequired',
      reportExpectedOn: null,
      files: [],
    },
    record,
  ].map((r, i) => (i ? r : { ...r, noLongerAppliesAt: '2026-03-01T08:00:00Z' })),
};

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe("a student's diagnosis page, with the real translations", () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  async function openPage(translated: typeof arabic | typeof english) {
    // Being allowed to see the page is the API's decision, so the user has no permission.
    TestBed.overrideProvider(AuthService, {
      useValue: {
        accessToken: () => null,
        isAuthenticated: () => false,
        user: () => null,
        permissions: () => new Set(),
        hasPermission: () => false,
        hasPermissionAny: () => false,
      },
    });
    const opened = await openCatalog(
      '/diagnosis/students/s1',
      [{ path: 'diagnosis', children: diagnosisRoutes }],
      [],
      translated,
    );
    await opened.tick();
    opened.http.expectOne(PAGE).flush(page);
    await opened.tick();
    return opened;
  }

  it.each([
    { ...arabic, text: 'لا يمكنك إجراء هذا التغيير على صفحة تشخيص هذا الطالب.' },
    { ...english, text: "You cannot make this change to this student's diagnosis page." },
  ])('refuses a change without naming who may make it ($language)', async (given) => {
    const { text, ...translated } = given;
    const { el, http, tick } = await openPage(translated);
    el.querySelector<HTMLElement>('app-report-expectation button:last-child')!.click();
    http
      .expectOne('/api/v1/diagnosis/medical-diagnoses/m1/report-expectation')
      .flush(
        { code: 'diagnosis.medical_diagnoses.supervisor_only' },
        { status: 403, statusText: 'Forbidden' },
      );
    http.expectOne(PAGE).flush(page);
    await tick();
    expect(el.querySelector('[role=alert]')!.textContent!.trim()).toBe(text);
  });

  it.each([
    {
      ...arabic,
      dir: 'rtl',
      texts: [
        'التشخيصات الطبية',
        'التوحد',
        'نمائي',
        'شديدة جدًا',
        'لم يعد ينطبق',
        'خارج المملكة',
        'التقرير غير مرفق',
        'التقرير غير مطلوب',
        'تقرير تقييم',
      ],
      add: 'إضافة تشخيص طبي',
      addFile: 'إضافة ملف',
      mark: 'يبقى "التوحد" محفوظًا',
    },
    {
      ...english,
      dir: 'ltr',
      texts: [
        'Medical diagnoses',
        'Autism',
        'Profound',
        'No longer applies',
        'Outside the Kingdom',
        'Report missing',
        'Report not required',
        'Assessment report',
      ],
      add: 'Add a medical diagnosis',
      addFile: 'Add a file',
      mark: '"Autism" stays on file',
    },
  ])(
    'has every text ($language)',
    async ({ language, translations, dir, texts, add, addFile, mark }) => {
      const { el, http, tick, harness } = await openPage({
        language,
        translations,
      } as typeof arabic | typeof english);
      expect(document.documentElement.dir).toBe(dir);
      for (const text of texts) expect(el.textContent).toContain(text);
      expect(el.textContent).not.toMatch(RAW);

      const click = async (selector: string) => {
        el.querySelector<HTMLElement>(selector)!.click();
        await tick();
        await harness.fixture.whenStable();
      };
      await click('app-student-facts-card button');
      expect(el.textContent).not.toMatch(RAW);

      await click('app-medical-diagnosis-record .actions button');
      expect(document.querySelector('app-confirm-dialog')!.textContent).toContain(mark);

      await click('app-medical-files .head button');
      expect(document.querySelector('app-attach-file-dialog')!.textContent).not.toMatch(RAW);

      await click('app-medical-files li button:last-child');
      http.expectOne('/api/v1/diagnosis/medical-files/Report/openings').flush([]);
      await tick();
      expect(document.querySelector('app-file-openings-dialog')!.textContent).not.toMatch(RAW);

      await click('app-report-expectation button');
      expect(el.textContent).not.toMatch(RAW);

      await click('app-medical-diagnoses-card .title button');
      const dialog = document.querySelector('app-add-medical-diagnosis-dialog')!;
      [...dialog.querySelectorAll<HTMLElement>('button')]
        .find((b) => b.textContent!.includes(addFile))!
        .click();
      await tick();
      expect(dialog.textContent).toContain(add);
      expect(dialog.textContent).not.toMatch(RAW);
    },
  );
});
