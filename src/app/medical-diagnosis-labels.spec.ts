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
  facts: {
    noorCategory: 'Noor',
    disabilityCardNumber: '7',
    disabilityCardExpiry: '2027-05-06',
    updatedBy: sara,
    updatedAt: '2026-02-02T08:00:00Z',
    version: 5,
  },
  medicalDiagnoses: [
    { ...record, id: 'm2', state: 'NoLongerApplies', noLongerAppliesBy: sara },
    record,
  ].map((r, i) => (i ? r : { ...r, noLongerAppliesAt: '2026-03-01T08:00:00Z' })),
};

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe("a student's diagnosis page, with the real translations", () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  it.each([
    {
      ...arabic,
      dir: 'rtl',
      texts: ['التشخيصات الطبية', 'التوحد', 'نمائي', 'شديدة جدًا', 'لم يعد ينطبق', 'خارج المملكة'],
      add: 'إضافة تشخيص طبي',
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
      ],
      add: 'Add a medical diagnosis',
      mark: '"Autism" stays on file',
    },
  ])('has every text ($language)', async ({ language, translations, dir, texts, add, mark }) => {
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
    const { el, http, tick, harness } = await openCatalog(
      '/diagnosis/students/s1',
      [{ path: 'diagnosis', children: diagnosisRoutes }],
      [],
      { language, translations },
    );
    await tick();
    http.expectOne(PAGE).flush(page);
    await tick();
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

    await click('app-medical-diagnosis-record button');
    expect(document.querySelector('app-confirm-dialog')!.textContent).toContain(mark);

    await click('app-medical-diagnoses-card .title button');
    const dialog = document.querySelector('app-add-medical-diagnosis-dialog')!;
    expect(dialog.textContent).toContain(add);
    expect(dialog.textContent).not.toMatch(RAW);
  });
});
