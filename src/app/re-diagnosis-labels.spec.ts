import { TestBed } from '@angular/core/testing';
import { AuthService } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { diagnosisRoutes } from '@modules/diagnosis/diagnosis.routes';
import {
  API,
  diagnosis,
  motor,
  quantityItem,
  ratingItem,
  readOnly,
  sara,
  section,
  speech,
  student,
  voice,
} from '@modules/diagnosis/testing/sections';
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
const RAW = /(diagnosis|definitions|common|validation|status)\.[a-zA-Z_]|[{}]/;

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
  current: {
    category: { id: 'c1', code: 'ASD', nameAr: 'توحد', nameEn: 'Autism' },
    degree: null,
    educationalDiagnosisId: 'e2',
    approvedAt: '2027-03-12T08:00:00Z',
  },
  reDiagnosis: {
    canStart: true,
    dueOn: '2999-05-06',
    setBy: sara,
    setAt: '2026-04-01T08:00:00Z',
    version: 3,
  },
  medicalDiagnoses: [],
};
const options = {
  fromDiagnosisId: 'e2',
  approvedAt: '2027-03-12T08:00:00Z',
  checklists: [
    {
      checklistId: 'cl1',
      name: { ar: 'تقييم النطق', en: 'Speech assessment' },
      usedVersion: 2,
      newerVersion: 3,
    },
  ],
  openDiagnosisId: null,
  hasHiddenSections: true,
};
const approved = {
  id: 'e1',
  purpose: 'FirstDiagnosis',
  state: 'Approved',
  startedAt: '2026-03-05T08:00:00Z',
  startedBy: sara,
};

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('the re-diagnosis screens, with the real translations', () => {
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
    const text = (root: Element = opened.el) => root.textContent!.replace(/\s+/g, ' ');
    return {
      ...opened,
      text,
      click: async (label: string, root: ParentNode = opened.el) => {
        [...root.querySelectorAll('button')].find((b) => b.textContent!.includes(label))!.click();
        await opened.tick();
      },
    };
  }

  it.each([
    {
      ...arabic,
      list: ['إعادة التشخيص · 05/03/2027', 'آخر تشخيص معتمد', 'تشخيص سابق'],
      due: 'موعد إعادة التشخيص: 06/05/2999',
      versions: ['الإصدار 2، كالمرة السابقة', 'الإصدار 3، وهو الجديد'],
      notes: [
        'تبقى الأقسام المخفية عن ولي الأمر مخفية في التشخيص الجديد.',
        'يُمسح الموعد المحدد لإعادة التشخيص عند بدئها، ويعود إن أُلغيت ولم يُحدد موعد آخر.',
      ],
    },
    {
      ...english,
      list: ['Re-diagnosis · 05/03/2027', 'Latest approved', 'Earlier diagnosis'],
      due: 'Due date of the re-diagnosis: 06/05/2999',
      versions: ['Version 2, as last time', 'Version 3, the new one'],
      notes: [
        'In the new diagnosis, sections hidden from the guardian stay hidden.',
        'Starting it clears the due date that is set. The date comes back if the new diagnosis is cancelled and no other date was set.',
      ],
    },
  ])('have every text on the diagnosis page and in the dialog ($language)', async (given) => {
    const { el, http, tick, text, click } = await open('/diagnosis/students/s1', given);
    const t = given.translations.diagnosis.reDiagnosis;
    http.expectOne(`${API}/students/s1/medical-diagnoses`).flush(page);
    await tick();
    http.expectOne(`${API}/students/s1/care-team`).flush({
      student,
      canAddAnyone: false,
      canAddMatching: false,
      canRemove: false,
      members: [],
      requiredSpecializations: [],
    });
    http
      .expectOne(`${API}/students/s1/educational-diagnoses`)
      .flush([
        { ...approved, id: 'e2', purpose: 'ReDiagnosis', startedAt: '2027-03-05T08:00:00Z' },
        approved,
      ]);
    await tick();
    expect(document.documentElement.dir).toBe(given.dir);
    for (const expected of [...given.list, given.due]) expect(text()).toContain(expected);
    expect(text()).not.toMatch(RAW);

    await click(t.changeDate);
    expect(text()).toContain(t.dueHint);
    expect(text()).not.toMatch(RAW);

    await click(t.start.action);
    http.expectOne(`${API}/students/s1/re-diagnosis-options`).flush(options);
    await tick();
    const dialog = document.querySelector('app-start-re-diagnosis-dialog')!;
    for (const expected of [...given.versions, t.start.copies, ...given.notes]) {
      expect(text(dialog)).toContain(expected);
    }
    expect(text(dialog)).not.toMatch(RAW);
    expect(el.querySelector('app-re-diagnosis-card')).toBeTruthy();
  });

  it.each([
    {
      ...arabic,
      texts: [
        'قبول الإحالة',
        'لهذا الطالب تشخيص تربوي معتمد، لذلك فإن قبول الإحالة يبدأ إعادة تشخيص انطلاقًا منه. ولا يمكن تغيير القرار لاحقًا.',
        'إن كان لإعادة التشخيص موعد محدد فسيُمسح، ويعود إن أُلغيت ولم يُحدد موعد آخر.',
        'الإصدار 3، وهو الجديد',
      ],
    },
    {
      ...english,
      texts: [
        'Accept the referral',
        'This student has an approved educational diagnosis, so accepting starts a re-diagnosis from it. The decision cannot be changed later.',
        'If a due date is set for a re-diagnosis, it is cleared. It comes back if the new diagnosis is cancelled and no other date was set.',
        'Version 3, the new one',
      ],
    },
  ])('have every text when a referral starts one ($language)', async (given) => {
    const { http, tick, text, click } = await open('/diagnosis/referrals/r1', given);
    http.expectOne(`${API}/referrals/r1`).flush({
      id: 'r1',
      student,
      report: 'Observed',
      state: 'Submitted',
      sentBy: sara,
      sentAt: '2028-01-01T08:00:00Z',
      decidedBy: null,
      decidedAt: null,
      declineReason: null,
      educationalDiagnosisId: null,
      canDecide: true,
      startsReDiagnosis: true,
    });
    await tick();
    await click(given.translations.diagnosis.referrals.accept.action);
    http.expectOne(`${API}/students/s1/re-diagnosis-options`).flush(options);
    await tick();
    const dialog = document.querySelector('app-start-re-diagnosis-dialog')!;
    for (const expected of given.texts) expect(text(dialog)).toContain(expected);
    expect(text(dialog)).not.toMatch(RAW);
  });

  it.each([
    {
      ...arabic,
      texts: ['التشخيص التربوي السابق', 'ضعف السمع', 'هذا القسم موقّع. افتحه وأعده أولًا'],
    },
    {
      ...english,
      texts: [
        'Earlier educational diagnosis',
        'Hearing loss',
        'This section is signed. Open it and return it',
      ],
    },
  ])('have every text on what a later medical diagnosis links to ($language)', async (given) => {
    const { http, tick, text } = await open('/diagnosis/educational-diagnoses/e1', given);
    const items = [
      { skillItemId: 'k8', nameAr: 'يهمهم', nameEn: 'Hums', type: 'Rating', skillArea: voice },
    ];
    http.expectOne(`${API}/educational-diagnoses/e1`).flush({
      ...diagnosis,
      purpose: 'ReDiagnosis',
      previousDiagnosisId: 'e0',
      newlyLinked: {
        medicalDiagnoses: [
          {
            id: 'm2',
            diagnosis: { id: 'd2', code: 'HEAR', nameAr: 'ضعف السمع', nameEn: 'Hearing loss' },
            enteredAt: '2026-03-20T08:00:00Z',
          },
        ],
        disciplines: [motor],
        sections: [
          { sectionId: 'sec1', discipline: speech, state: 'Signed', items },
          { sectionId: 'sec2', discipline: motor, state: 'Open', items },
        ],
      },
    });
    await tick();
    for (const expected of given.texts) expect(text()).toContain(expected);
    expect(text()).not.toMatch(RAW);
  });

  it.each([
    {
      ...arabic,
      earlier: 'النتيجة السابقة (12/03/2026): 4 · مساعدة جزئية · كانت نقطة ضعف',
      now: 'النتيجة الجديدة: 8 · مع التذكير',
      otherwise: 'النتيجة السابقة (12/03/2026): 19 من 20 كلمة · كانت نقطة ضعف',
    },
    {
      ...english,
      earlier: 'Earlier result (12/03/2026): 4 · Partial help · Was a weak point',
      now: 'New result: 8 · With reminders',
      otherwise: 'Earlier result (12/03/2026): 19 of 20 words · Was a weak point',
    },
  ])('say which result is the earlier one and which the new one ($language)', async (given) => {
    const { http, tick, text } = await open('/diagnosis/sections/sec1', given);
    const { type, unit, target, direction } = ratingItem;
    const earlier = {
      type,
      unit,
      target,
      direction,
      rating: 4,
      value: null,
      answer: null,
      isWeakPoint: true,
      date: '2026-03-12',
    };
    http.expectOne(`${API}/sections/sec1`).flush({
      ...section,
      ...readOnly,
      earlierRatingMeanings: section.ratingMeanings,
      items: [
        { ...ratingItem, rating: 8, earlier },
        {
          ...quantityItem,
          value: 16,
          earlier: {
            ...earlier,
            type: quantityItem.type,
            unit: { ar: 'كلمة', en: 'words' },
            target: 20,
            direction: quantityItem.direction,
            rating: null,
            value: 19,
          },
        },
      ],
    });
    await tick();
    expect(text()).toContain(given.earlier);
    expect(text()).toContain(given.now);
    expect(text()).toContain(given.otherwise);
    expect(text()).not.toMatch(RAW);
  });
});
