import { TestBed } from '@angular/core/testing';
import { AuthService, SpecialEducationScopeService } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { DEGREES, OUTCOMES } from '@modules/diagnosis/data-access/models';
import { diagnosisRoutes } from '@modules/diagnosis/diagnosis.routes';
import {
  APPROVE,
  DIAGNOSIS,
  REVIEW,
  autism,
  naming,
  proposal,
  review,
} from '@modules/diagnosis/testing/open-review';
import {
  API,
  diagnosis,
  openSection,
  readOnly,
  sara,
  section,
} from '@modules/diagnosis/testing/sections';
import arRoot from '../../public/i18n/ar.json';
import arDiagnosis from '../../public/i18n/diagnosis/ar.json';
import enDiagnosis from '../../public/i18n/diagnosis/en.json';
import enRoot from '../../public/i18n/en.json';

const arabic = { language: 'ar' as const, translations: { ...arRoot, diagnosis: arDiagnosis } };
const english = { language: 'en' as const, translations: { ...enRoot, diagnosis: enDiagnosis } };

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(diagnosis|definitions|common|validation|status)\.[a-z_]|[{}]/;

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('the approval of an educational diagnosis, with the real translations', () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  async function open(url: string, given: typeof arabic | typeof english) {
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
    TestBed.overrideProvider(SpecialEducationScopeService, {
      useValue: {
        ensure: () => Promise.resolve({ isHeadSupervisor: true, supervisorBranches: [] }),
        scope: () => ({ isHeadSupervisor: true, supervisorBranches: [] }),
        isSupervisor: () => true,
      },
    });
    const opened = await openCatalog(
      url,
      [{ path: 'diagnosis', children: diagnosisRoutes }],
      [],
      given,
    );
    await opened.tick();
    return opened;
  }

  it.each([
    {
      ...arabic,
      dir: 'rtl',
      texts: ['لا يُحفظ أي شيء في هذه الصفحة قبل الاعتماد', 'نتيجة الأهلية', 'مؤهل'],
      hint: 'فئات التشخيصات الطبية الحالية: اضطراب طيف التوحد وحسي.',
      final: 'بعد الاعتماد لا يمكن تغيير أي شيء',
    },
    {
      ...english,
      dir: 'ltr',
      texts: ['Nothing on this page is saved until you approve', 'Eligibility outcome', 'Eligible'],
      hint: 'Categories of the current medical diagnoses: Autism spectrum and Sensory.',
      final: 'After approval nothing can be changed',
    },
  ])('has every text in the review ($language)', async (given) => {
    const { el, http, tick } = await open('/diagnosis/educational-diagnoses/e1/review', given);
    const t = given.translations.diagnosis.approval;
    http.expectOne(REVIEW).flush({
      ...review,
      sections: [
        ...review.sections,
        {
          ...review.sections[0],
          sectionId: 'sec3',
          items: [
            {
              ...naming,
              itemId: 'i9',
              isWeakPoint: false,
              isStrength: true,
              proposal: { ...proposal, decision: 'Monitor' },
            },
            { ...naming, itemId: 'i10', isWeakPoint: false },
          ],
        },
        { ...review.sections[0], sectionId: 'sec4', items: [] },
      ],
    });
    await tick();
    expect(document.documentElement.dir).toBe(given.dir);
    const text = () => el.textContent!.replace(/\s+/g, ' ');
    for (const expected of given.texts) expect(text()).toContain(expected);
    expect(text()).toContain(given.hint);
    expect(text()).toContain(t.noProposal);
    expect(text()).toContain(t.noLongerFits);
    expect(text()).toContain(t.aboveAge);
    expect(text()).toContain(t.nothingToDecide);

    [...el.querySelectorAll<HTMLInputElement>('#approval-outcome input')].at(-1)!.click();
    await tick();
    expect(text()).toContain(t.reviewDate);
    el.querySelector<HTMLButtonElement>('.bar button[type=submit]')!.click();
    await tick();
    expect(text()).not.toMatch(RAW);
  });

  it.each([arabic, english])('says that approving is final ($language)', async (given) => {
    const { el, http, tick, accept, requestTo } = await open(
      '/diagnosis/educational-diagnoses/e1/review',
      given,
    );
    const t = given.translations.diagnosis;
    http
      .expectOne(REVIEW)
      .flush({ ...review, sections: [{ ...review.sections[0], items: [naming] }] });
    await tick();
    el.querySelector('#approval-category')!.dispatchEvent(new Event('focusin'));
    (await requestTo('/api/v1/catalog/medical-categories/lookup')).flush([
      { ...autism, isActive: true, isEffectivelyActive: true },
    ]);
    await tick();
    document.querySelector<HTMLElement>('mat-option')!.click();
    el.querySelector<HTMLInputElement>('#approval-outcome input')!.click();
    await tick();
    el.querySelector<HTMLButtonElement>('.bar button[type=submit]')!.click();
    await tick();
    const dialog = document.querySelector('app-confirm-dialog')!.textContent!;
    expect(dialog).toContain(t.approval.confirmMessage);
    expect(dialog).not.toMatch(RAW);
    await accept();
    http
      .expectOne(APPROVE)
      .flush(
        { code: 'diagnosis.educational_diagnoses.not_submitted' },
        { status: 409, statusText: 'Conflict' },
      );
    await tick();
    expect(el.querySelector('.bar')!.textContent).toContain(
      t.errors.educational_diagnoses.not_submitted,
    );
  });

  const cases = [arabic, english].flatMap((given) =>
    OUTCOMES.map((outcome, n) => ({ ...given, outcome, degree: DEGREES[n + 1] })),
  );
  it.each(cases)(
    'has every text on an approved diagnosis ($language, $outcome)',
    async ({ outcome, degree, ...given }) => {
      const { el, http, tick } = await open('/diagnosis/educational-diagnoses/e1', given);
      const t = given.translations.diagnosis;
      http.expectOne(DIAGNOSIS).flush({
        ...diagnosis,
        state: 'Approved',
        canEdit: false,
        sections: [{ ...openSection, state: 'Signed', canFill: false }],
        result: {
          category: autism,
          degree,
          recommendations: null,
          outcome,
          reviewDate: null,
          approvedBy: sara,
          approvedAt: '2026-03-12T08:00:00Z',
        },
      });
      await tick();
      const card = el.querySelector('app-diagnosis-result-card')!.textContent!;
      expect(card).toContain(t.approval.outcomes[outcome]);
      expect(card).toContain(t.approval.degrees[degree]);
      expect(el.textContent).toContain(t.educational.approvedNote);
      expect(el.textContent).not.toMatch(RAW);
    },
  );

  it.each([
    { ...arabic, texts: ['أكده', 'اقترحه', 'لم يُقترح قرار لهذا البند.'] },
    {
      ...english,
      texts: ['Confirmed by', 'Proposed by', 'No decision was proposed for this item.'],
    },
  ])('has every text on the decisions of a section ($language)', async (given) => {
    const { el, http, tick } = await open('/diagnosis/sections/sec1', given);
    const decision = {
      decision: 'NoAction' as const,
      priority: null,
      note: null,
      isNoteInternal: false,
      confirmedBy: sara,
      confirmedAt: '2026-03-12T08:00:00Z',
    };
    const [first, second] = section.items;
    http.expectOne(`${API}/sections/sec1`).flush({
      ...section,
      ...readOnly,
      state: 'Signed',
      diagnosisState: 'Approved',
      items: [
        { ...first, isWeakPoint: true, proposal, decision },
        { ...second, isWeakPoint: true, decision },
      ],
    });
    await tick();
    for (const text of given.texts) expect(el.textContent).toContain(text);
    expect(el.textContent).not.toMatch(RAW);
  });

  it.each([
    { ...arabic, from: 'التشخيص التربوي المعتمد في' },
    { ...english, from: 'The educational diagnosis approved on' },
  ])("has every text on the student's current category ($language)", async (given) => {
    const { el, http, tick } = await open('/diagnosis/students/s1', given);
    const current = {
      category: autism,
      degree: 'Mild',
      educationalDiagnosisId: 'e1',
      approvedAt: '2026-03-12T08:00:00Z',
    };
    const facts = {
      noorCategory: null,
      disabilityCardNumber: null,
      disabilityCardExpiry: null,
      updatedBy: null,
      updatedAt: null,
      version: null,
    };
    http.expectOne(`${API}/students/s1/medical-diagnoses`).flush({
      student: diagnosis.student,
      facts,
      current,
      reDiagnosis: null,
      medicalDiagnoses: [],
    });
    await tick();
    const card = el.querySelector('app-current-category-card')!.textContent!;
    expect(card).toContain(given.from);
    expect(card).toContain(given.translations.diagnosis.approval.degrees.Mild);
    expect(card).not.toMatch(RAW);
  });
});
