import { TestBed } from '@angular/core/testing';
import { AuthService } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { diagnosisRoutes } from '@modules/diagnosis/diagnosis.routes';
import arRoot from '../../public/i18n/ar.json';
import arDiagnosis from '../../public/i18n/diagnosis/ar.json';
import enDiagnosis from '../../public/i18n/diagnosis/en.json';
import enRoot from '../../public/i18n/en.json';

const arabic = {
  language: 'ar' as const,
  dir: 'rtl',
  translations: { ...arRoot, diagnosis: arDiagnosis },
};
const english = {
  language: 'en' as const,
  dir: 'ltr',
  translations: { ...enRoot, diagnosis: enDiagnosis },
};

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(diagnosis|definitions|common|validation|status)\.\w|[{}]/;

const API = '/api/v1/diagnosis';
const sara = { id: 'u1', fullName: 'سارة', fullNameEn: 'Sara' };
const student = {
  id: 's1',
  studentNumber: 'RA-1',
  fullNameAr: 'طالب',
  fullNameEn: 'Student',
  status: 'Active',
  branchId: 'b1',
};
const speech = { id: 'p1', code: 'SPEECH', nameAr: 'نطق', nameEn: 'Speech' };
const page = {
  student,
  canEdit: true,
  canAdd: true,
  canOpenFiles: true,
  canAcceptUploads: false,
  facts: {
    noorCategory: null,
    disabilityCardNumber: null,
    disabilityCardExpiry: null,
    updatedBy: null,
    updatedAt: null,
    version: null,
  },
  current: null,
  reDiagnosis: null,
  medicalDiagnoses: [],
};
const team = {
  student,
  canAddAnyone: true,
  canAddMatching: true,
  canRemove: true,
  members: [
    {
      user: { id: 'u2', fullName: 'منى', fullNameEn: 'Mona' },
      specializations: [],
      isOutsideSpecialization: true,
      addedBy: sara,
      addedAt: '2026-02-01T08:00:00Z',
    },
  ],
  requiredSpecializations: [{ specialization: speech, isCovered: false }],
};
const candidate = (id: string, matches: boolean) => ({
  user: { id, fullName: id, fullNameEn: null },
  specializations: matches ? [speech] : [],
  matches,
});
const started = {
  id: 'e1',
  purpose: 'FirstDiagnosis',
  state: 'InProgress',
  startedAt: '2026-03-05T08:00:00Z',
  startedBy: sara,
};

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('the care team screens, with the real translations', () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  async function open(url: string, { language, translations }: typeof arabic | typeof english) {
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
    const opened = await openCatalog(url, [{ path: 'diagnosis', children: diagnosisRoutes }], [], {
      language,
      translations,
    });
    await opened.tick();
    return opened;
  }

  it.each([
    {
      ...arabic,
      texts: ['فريق الرعاية', 'التخصصات المطلوبة', 'غير مغطى', 'خارج التخصص', 'التشخيصات التربوية'],
      groups: ['تخصصهم من التخصصات المطلوبة', 'بقية كادر الفرع'],
      ends: 'تنتهي فورًا صلاحية منى',
    },
    {
      ...english,
      texts: [
        'Care team',
        'Required specializations',
        'Not covered',
        'Outside specialization',
        'Educational diagnoses',
      ],
      groups: ['Matching a required specialization', 'Other staff of the branch'],
      ends: 'Mona loses the access',
    },
  ])('have every text on the diagnosis page ($language)', async (given) => {
    const { el, http, tick, requestTo, harness } = await open('/diagnosis/students/s1', given);
    http.expectOne(`${API}/students/s1/medical-diagnoses`).flush(page);
    await tick();
    http.expectOne(`${API}/students/s1/care-team`).flush(team);
    http.expectOne(`${API}/students/s1/educational-diagnoses`).flush([started]);
    await tick();
    expect(document.documentElement.dir).toBe(given.dir);
    for (const text of given.texts) expect(el.textContent).toContain(text);
    expect(el.textContent).not.toMatch(RAW);

    // Removing says that access ends at once.
    el.querySelector<HTMLElement>('app-care-team-card .member button')!.click();
    await tick();
    await harness.fixture.whenStable();
    const confirm = document.querySelector('app-confirm-dialog')!;
    expect(confirm.textContent).toContain(given.ends);
    expect(confirm.textContent).not.toMatch(RAW);

    el.querySelector<HTMLElement>('app-care-team-card .title button')!.click();
    await tick();
    const staff = Array.from({ length: 50 }, (_, i) => candidate(`u${i + 10}`, i === 0));
    (await requestTo(`${API}/students/s1/care-team/candidates`)).flush(staff);
    await tick();
    const dialog = document.querySelector('app-add-care-team-member-dialog')!;
    for (const text of given.groups) expect(dialog.textContent).toContain(text);
    expect(dialog.textContent).toContain('50');
    expect(dialog.textContent).not.toMatch(RAW);
  });

  it.each([
    { ...arabic, title: 'طلابي', name: 'طالب' },
    { ...english, title: 'My students', name: 'Student' },
  ])('have every text on "My students" ($language)', async (given) => {
    const { el, requestTo, tick } = await open('/diagnosis/my-students', given);
    (await requestTo(`${API}/care-team/my-students`)).flush({
      items: [{ student, addedAt: '2026-03-05T08:00:00Z' }],
      page: 1,
      pageSize: 20,
      totalCount: 1,
    });
    await tick();
    expect(el.querySelector('h1')!.textContent).toContain(given.title);
    expect(el.querySelector('td a')!.textContent).toContain(given.name);
    expect(el.textContent).not.toMatch(RAW);
  });
});
