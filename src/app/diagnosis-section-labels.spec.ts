import { TestBed } from '@angular/core/testing';
import { AuthService } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { SectionDetails } from '@modules/diagnosis/data-access/section-models';
import { diagnosisRoutes } from '@modules/diagnosis/diagnosis.routes';
import {
  API,
  ali,
  diagnosis,
  huda,
  mona,
  motor,
  openSection,
  quantityItem,
  readOnly,
  sara,
  section,
  speech,
  withChecklist,
  yesNoItem,
} from '@modules/diagnosis/testing/sections';
import arRoot from '../../public/i18n/ar.json';
import arDiagnosis from '../../public/i18n/diagnosis/ar.json';
import enDiagnosis from '../../public/i18n/diagnosis/en.json';
import enRoot from '../../public/i18n/en.json';

const arabic = {
  language: 'ar' as const,
  translations: { ...arRoot, diagnosis: arDiagnosis },
};
const english = {
  language: 'en' as const,
  translations: { ...enRoot, diagnosis: enDiagnosis },
};

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(diagnosis|definitions|common|validation|status)\.[a-z_]|[{}]/;

/** The section as a Supervisor reads it, with a report of an outside centre and every kind of note. */
const full: SectionDetails = {
  ...section,
  state: 'Returned',
  returnReason: 'Hearing level',
  returnedBy: sara,
  returnedAt: '2026-03-09T08:00:00Z',
  needsReassign: true,
  note: 'Ask the family',
  isNoteInternal: true,
  items: [...section.items, { ...quantityItem, id: 'i4', direction: 'LowerIsBetter' }],
  outsideReport: {
    centreName: 'Hope Centre',
    fileName: 'report.pdf',
    contentType: 'application/pdf',
    sizeBytes: 10,
    addedBy: sara,
    addedAt: '2026-03-07T08:00:00Z',
  },
  canEditItems: true,
  canAssign: true,
  canCompleteFromOutsideReport: true,
};

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('the diagnosis section screens, with the real translations', () => {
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
    const { el, tick } = opened;
    const dialogs = () => [...document.querySelectorAll('mat-dialog-container')];
    return {
      ...opened,
      /** Clicks a button and answers with the dialog it opened. */
      openDialog: async (text: string) => {
        [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(text))!.click();
        await tick();
        return dialogs().at(-1)!;
      },
    };
  }

  it.each([
    { ...arabic, texts: ['أقسام التشخيص', 'المشرفون', 'يحتاج إلى إعادة إسناد', 'ملغى'] },
    { ...english, texts: ['Sections', 'The Supervisors', 'Needs reassigning', 'Cancelled'] },
  ])('have every text on the educational diagnosis page ($language)', async (given) => {
    const { el, http, tick, requestTo, openDialog } = await open(
      '/diagnosis/educational-diagnoses/e1',
      given,
    );
    const t = given.translations.diagnosis;
    const sections = [
      openSection,
      { ...openSection, id: 'sec2', discipline: motor, assignee: null, isFromOutsideReport: true },
      { ...openSection, id: 'sec3', needsReassign: true },
      { ...openSection, id: 'sec4', state: 'Returned' as const, returnReason: 'Hearing level' },
      {
        ...openSection,
        id: 'sec5',
        state: 'Signed' as const,
        signedBy: mona,
        signedAt: '2026-03-09T08:00:00Z',
      },
    ];
    http
      .expectOne(`${API}/educational-diagnoses/e1`)
      .flush({ ...diagnosis, state: 'Submitted', submittedAt: '2026-03-09T08:00:00Z', sections });
    await tick();
    expect(el.textContent).not.toMatch(RAW);
    expect(el.textContent).toContain(t.educational.submittedNote);

    const pick = await openDialog(t.sections.pick.action);
    http
      .expectOne(`${API}/educational-diagnoses/e1/section-options`)
      .flush([{ discipline: speech, isSuggested: true }]);
    await tick();
    (await requestTo(`${API}/educational-diagnoses/e1/assignees`)).flush([huda, ali]);
    await tick();
    expect(pick.textContent).toContain(t.sections.give.joins);
    expect(pick.textContent).not.toMatch(RAW);

    const cancel = await openDialog(t.educational.cancel.action);
    expect(cancel.textContent).toContain(t.educational.cancel.reason);
    expect(cancel.textContent).not.toMatch(RAW);

    const texts = el.textContent!;
    for (const text of given.texts.slice(0, 3)) expect(texts).toContain(text);
  });

  it.each([
    { ...arabic, cancelled: 'هذا التشخيص التربوي ملغى' },
    { ...english, cancelled: 'This educational diagnosis is cancelled' },
  ])('have every text on a cancelled diagnosis ($language)', async (given) => {
    const { el, http, tick } = await open('/diagnosis/educational-diagnoses/e1', given);
    http.expectOne(`${API}/educational-diagnoses/e1`).flush({
      ...diagnosis,
      state: 'Cancelled',
      cancelledBy: sara,
      cancelledAt: '2026-03-09T08:00:00Z',
      cancelReason: 'Moved away',
      sections: [],
      canEdit: false,
    });
    await tick();
    expect(el.textContent).toContain(given.cancelled);
    expect(el.textContent).not.toMatch(RAW);
  });

  it.each([
    {
      ...arabic,
      texts: [
        'بنود المهارات',
        'أدوات التقييم',
        'الأعلى أفضل',
        'الأقل أفضل',
        'لا يرى ولي الأمر',
        'مع التذكير',
        'تقرير مركز خارجي مرخص',
      ],
      unanswered: 'بنود بلا إجابة: 3 من 4',
    },
    {
      ...english,
      texts: [
        'Skill items',
        'Tools applied',
        'Higher is better',
        'Lower is better',
        'The guardian never sees an internal note',
        'With reminders',
        'Report of an outside licensed centre',
      ],
      unanswered: 'Items without an answer: 3 of 4',
    },
  ])('have every text on the section page ($language)', async (given) => {
    const { el, http, tick, openDialog } = await open('/diagnosis/sections/sec1', given);
    const t = given.translations.diagnosis.sections;
    http.expectOne(`${API}/sections/sec1`).flush(full);
    await tick();
    http.expectOne(`${API}/sections/sec1/tool-options`).flush([]);
    await tick();
    for (const text of given.texts) expect(el.textContent).toContain(text);
    expect(el.textContent).not.toMatch(RAW);

    const add = await openDialog(t.items.add);
    http.expectOne(`${API}/sections/sec1/item-options`).flush([
      {
        skillItemId: 'k8',
        nameAr: 'يقلد',
        nameEn: 'Imitates',
        type: 'Rating',
        skillArea: yesNoItem.skillArea,
      },
    ]);
    await tick();
    expect(add.textContent).toContain(t.items.addChosen);
    expect(add.textContent).not.toMatch(RAW);

    const report = await openDialog(t.outside.change);
    expect(report.textContent).toContain(t.outside.keepsFile);
    expect(report.textContent).not.toMatch(RAW);

    const sign = await openDialog(t.sign.action);
    expect(sign.textContent).toContain(given.unanswered);
    expect(sign.textContent).not.toMatch(RAW);
  });

  it.each([
    {
      ...arabic,
      texts: ['تقييم النطق', 'الإصدار 2', 'الاستماع', '67%', 'لا يوجد ما يُحسب', 'نعم', 'لم يُقيّم'],
      needsNote: 'اكتب في الملاحظة سبب عدم تقييم البند.',
      itemCount: 'عدد البنود: 133',
    },
    {
      ...english,
      texts: ['Speech assessment', 'Version 2', 'Listening', '67%', 'Nothing to count', 'Yes'],
      needsNote: 'Write in the note why the item was not assessed.',
      itemCount: 'Number of items: 133',
    },
  ])('have every text on a section with a checklist ($language)', async (given) => {
    const { el, http, tick, openDialog } = await open('/diagnosis/sections/sec1', given);
    const t = given.translations.diagnosis.sections;
    http.expectOne(`${API}/sections/sec1`).flush(withChecklist);
    await tick();
    http.expectOne(`${API}/sections/sec1/tool-options`).flush([]);
    await tick();
    for (const text of given.texts) expect(el.textContent).toContain(text);

    [...el.querySelectorAll('button')]
      .find((b) => b.textContent!.includes(t.items.aboveAgeItems))!
      .click();
    await tick();
    expect(el.textContent).toContain(t.items.aboveAgeNote);
    [...el.querySelectorAll<HTMLInputElement>('input[name=answer-c2]')].at(-1)!.click();
    await tick();
    expect(el.textContent).toContain(given.needsNote);
    expect(el.textContent).toContain(t.checklists.lastSaveNote);
    expect(el.textContent).not.toMatch(RAW);

    const add = await openDialog(t.checklists.add);
    http.expectOne(`${API}/sections/sec1/checklist-options`).flush([
      {
        checklistId: 'cl2',
        nameAr: 'تقييم شامل',
        nameEn: 'Full assessment',
        versionNumber: 1,
        itemCount: 133,
      },
    ]);
    await tick();
    expect(add.textContent).toContain(given.itemCount);
    expect(add.textContent).not.toMatch(RAW);
  });

  it.each([
    {
      ...arabic,
      texts: ['نقطة ضعف', 'حد نقاط الضعف'],
      decisions: ['إضافة إلى الخطة التربوية الفردية', 'متابعة', 'دون إجراء'],
      others: ['نقاط الضعف', 'نقاط القوة', 'الأولوية', 'اختر القرار المقترح.'],
      signed: ['القرارات المقترحة', 'اقترحه', 'نقطة قوة', 'أصبح هذا البند نقطة ضعف بعد توقيع'],
    },
    {
      ...english,
      texts: ['Weak point', 'Weak-point line'],
      decisions: ['Add to IEP', 'Monitor', 'No action'],
      others: ['Weak points', 'Strengths', 'Priority', 'Choose the proposed decision.'],
      signed: ['Proposed decisions', 'Proposed by', 'Strength', 'became a weak point after'],
    },
  ])('have every text on the weak points and their review ($language)', async (given) => {
    const { el, http, tick, openDialog } = await open('/diagnosis/sections/sec1', given);
    const t = given.translations.diagnosis.sections;
    const proposal = {
      decision: 'Monitor' as const,
      priority: 1,
      note: 'Ask the family',
      isNoteInternal: true,
      proposedBy: mona,
      proposedAt: '2026-03-09T08:00:00Z',
    };
    const weak: SectionDetails = {
      ...section,
      items: [
        { ...section.items[0], rating: 6, isWeakPoint: true },
        { ...quantityItem, value: 9.5, isWeakPoint: true, proposal },
        { ...yesNoItem, answer: 'Yes', proposal: { ...proposal, decision: 'AddToIep' } },
      ],
    };
    http.expectOne(`${API}/sections/sec1`).flush(weak);
    await tick();
    http.expectOne(`${API}/sections/sec1/tool-options`).flush([]);
    await tick();
    for (const text of given.texts) expect(el.textContent).toContain(text);

    const review = await openDialog(t.sign.action);
    expect(
      [...review.querySelectorAll('.weak-point')[0].querySelectorAll('.decisions label')].map(
        (label) => label.textContent!.trim(),
      ),
    ).toEqual(given.decisions);
    const buttons = [...review.querySelectorAll('button')];
    buttons.find((b) => b.textContent!.trim() === t.sign.action)!.click();
    await tick();
    for (const text of given.others) expect(review.textContent).toContain(text);
    expect(review.textContent).not.toMatch(RAW);

    [...review.querySelectorAll<HTMLInputElement>('input[type=radio]')][0].click();
    const priority = review.querySelector<HTMLInputElement>('input[type=number]')!;
    priority.value = '2';
    priority.dispatchEvent(new Event('input'));
    buttons.find((b) => b.textContent!.trim() === t.sign.action)!.click();
    http.expectOne(`${API}/sections/sec1/sign`).flush({ ...weak, ...readOnly, state: 'Signed' });
    await vi.waitFor(async () => {
      await tick();
      expect(el.querySelector('app-section-proposals')).toBeTruthy();
    });
    for (const text of given.signed) expect(el.textContent).toContain(text);
    expect(el.textContent).not.toMatch(RAW);
  });

  it.each([
    { ...arabic, texts: ['حد نقاط الضعف', 'غُيّر لهذا التشخيص', 'الرجوع إلى حد المدرسة'] },
    {
      ...english,
      texts: ['Weak-point line', 'Changed for this diagnosis', "Go back to the school's line"],
    },
  ])('have every text on a changed weak-point line ($language)', async (given) => {
    const { el, http, tick } = await open('/diagnosis/educational-diagnoses/e1', given);
    http
      .expectOne(`${API}/educational-diagnoses/e1`)
      .flush({ ...diagnosis, weakPointLine: 5, isLineOverridden: true });
    await tick();
    for (const text of given.texts) expect(el.textContent).toContain(text);
    expect(el.textContent).not.toMatch(RAW);
  });

  it.each([arabic, english])(
    'have every text on a section only read, and on its return ($language)',
    async (given) => {
      const { el, http, tick, openDialog } = await open('/diagnosis/sections/sec1', given);
      const t = given.translations.diagnosis.sections;
      http.expectOne(`${API}/sections/sec1`).flush({
        ...full,
        ...readOnly,
        state: 'Signed',
        needsReassign: false,
        signedBy: mona,
        signedAt: '2026-03-09T08:00:00Z',
        canReturn: true,
      });
      await tick();
      expect(el.textContent).toContain(t.note.internalTag);
      expect(el.textContent).not.toMatch(RAW);
      const back = await openDialog(t.return.action);
      expect(back.textContent).toContain(t.return.intro);
      expect(back.textContent).not.toMatch(RAW);
    },
  );
});
