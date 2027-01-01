import { TestBed } from '@angular/core/testing';
import { AuthService } from '@core';
import { openCatalog } from '@modules/catalog/testing/open-catalog';
import { DIAGNOSIS_MY_CHILD_CARDS } from '@modules/diagnosis';
import { OUTCOMES } from '@modules/diagnosis/data-access/models';
import { diagnosisRoutes } from '@modules/diagnosis/diagnosis.routes';
import {
  MY_CHILD,
  childDiagnosis,
  childPage,
  openMyChild,
} from '@modules/diagnosis/testing/open-my-child';
import {
  API,
  diagnosis,
  openSection,
  readOnly,
  sara,
  section,
  speech,
} from '@modules/diagnosis/testing/sections';
import { HomeData } from '@modules/home/data-access/models';
import { buildTasks } from '@modules/home/data-access/tasks';
import { HomeQueue } from '@modules/home/feature-home/home-queue';
import arRoot from '../../public/i18n/ar.json';
import arDiagnosis from '../../public/i18n/diagnosis/ar.json';
import enDiagnosis from '../../public/i18n/diagnosis/en.json';
import enRoot from '../../public/i18n/en.json';
import arHome from '../../public/i18n/home/ar.json';
import enHome from '../../public/i18n/home/en.json';

const arabic = {
  language: 'ar' as const,
  dir: 'rtl',
  translations: { ...arRoot, diagnosis: arDiagnosis, home: arHome },
};
const english = {
  language: 'en' as const,
  dir: 'ltr',
  translations: { ...enRoot, diagnosis: enDiagnosis, home: enHome },
};
type Translated = typeof arabic | typeof english;

/** A key without a translation would show as itself, and a sentence without its value as a mark. */
const RAW = /(diagnosis|definitions|common|validation|status|home)\.[a-z_]|[{}]/;

const ITEMS = `${API}/educational-diagnoses/e1/parent-items`;
const naming = {
  itemId: 'i1',
  sectionId: 'sec1',
  discipline: speech,
  nameAr: 'يسمي الصور',
  nameEn: 'Names pictures',
  type: 'Rating',
  unit: null,
  isChosen: true,
  answer: {
    rating: 5,
    value: null,
    answer: null,
    note: null,
    answeredBy: { id: 'u9', fullName: 'نورة', fullNameEn: 'Noura' },
    answeredAt: '2026-03-08T08:00:00Z',
  },
};
const parentItems = {
  isOn: true,
  canChoose: true,
  askedBy: sara,
  askedAt: '2026-03-07T08:00:00Z',
  items: [
    naming,
    { ...naming, itemId: 'i2', answer: null },
    { ...naming, itemId: 'i3', isChosen: false },
  ],
  version: 3,
};

const text = (el: Element) => el.textContent!.replace(/\s+/g, ' ');

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe("the guardian's view of the diagnosis, with the real translations", () => {
  afterEach(() => localStorage.removeItem('masara.lang'));

  describe('for staff', () => {
    async function open(url: string, given: Translated) {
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
        url,
        [{ path: 'diagnosis', children: diagnosisRoutes }],
        [],
        given,
      );
      await opened.tick();
      return opened;
    }

    const states = [arabic, english].flatMap((given) =>
      (
        [
          ['InProgress', false, 'fromApproval'],
          ['InProgress', true, 'notEvenApproved'],
          ['Approved', false, 'seen'],
          ['Approved', true, 'hidden'],
          ['Cancelled', false, 'never'],
        ] as const
      ).map(([state, isHidden, says]) => ({ ...given, state, isHidden, says })),
    );
    it.each(states)(
      'an educational diagnosis says what the guardian sees ($language, $state, hidden: $isHidden)',
      async ({ state, isHidden, says, ...given }) => {
        const { el, http, tick } = await open('/diagnosis/educational-diagnoses/e1', given);
        const t = given.translations.diagnosis;
        http.expectOne(`${API}/educational-diagnoses/e1`).flush({
          ...diagnosis,
          state,
          canEdit: false,
          canHide: true,
          isHiddenFromGuardian: isHidden,
          sections: [{ ...openSection, canFill: false, isHiddenFromGuardian: true }],
        });
        await tick();
        http.expectOne(ITEMS).flush(parentItems);
        await tick();
        expect(document.documentElement.dir).toBe(given.dir);
        expect(text(el.querySelector('app-guardian-view-card')!)).toContain(
          t.visibility.diagnosis[says],
        );
        expect(text(el.querySelector('app-sections-card')!)).toContain(t.visibility.hidden.section);
        const card = text(el.querySelector('app-parent-items-card')!);
        // The section of the items is hidden, which matters for as long as the guardian could answer.
        const isOn =
          state === 'InProgress'
            ? (['onButHidden', 'sectionHidden'] as const)
            : (['finished'] as const);
        for (const expected of [
          ...isOn,
          'informationOnly',
          'noAnswerYet',
          'noLongerAsked',
        ] as const) {
          expect(card).toContain(t.parentItems[expected]);
        }
        expect(text(el)).not.toMatch(RAW);
      },
    );

    it.each([arabic, english])(
      'showing again says that the guardian is notified ($language)',
      async (given) => {
        const { el, http, tick } = await open('/diagnosis/educational-diagnoses/e1', given);
        const t = given.translations.diagnosis.visibility;
        http.expectOne(`${API}/educational-diagnoses/e1`).flush({
          ...diagnosis,
          state: 'Approved',
          canHide: true,
          isHiddenFromGuardian: true,
        });
        await tick();
        [...el.querySelectorAll<HTMLElement>('app-guardian-view-card button')]
          .find((b) => b.textContent!.includes(t.show))!
          .click();
        await tick();
        const dialog = text(document.querySelector('app-confirm-dialog')!);
        expect(dialog).toContain(t.confirmShow.title);
        expect(dialog).toContain(
          t.confirmShow.message.replace('{{name}}', given.translations.diagnosis.educational.title),
        );
        expect(dialog).not.toMatch(RAW);
      },
    );

    it.each([
      { ...arabic, told: 'تصل إلى أولياء الأمر رسالة عن الأسئلة الجديدة.' },
      { ...english, told: 'The guardians get a message about new questions.' },
    ])('the parent items are chosen ($language)', async (given) => {
      const { el, http, tick } = await open('/diagnosis/educational-diagnoses/e1', given);
      const t = given.translations.diagnosis.parentItems;
      http.expectOne(`${API}/educational-diagnoses/e1`).flush(diagnosis);
      await tick();
      http.expectOne(ITEMS).flush({ ...parentItems, isOn: false, askedBy: null, askedAt: null });
      await tick();
      expect(text(el)).toContain(t.off);
      [...el.querySelectorAll<HTMLElement>('app-parent-items-card button')]
        .find((b) => b.textContent!.includes(t.choose))!
        .click();
      await tick();
      const dialog = text(document.querySelector('app-choose-parent-items-dialog')!);
      expect(dialog).toContain(t.chooseHint);
      expect(dialog).toContain(given.told);
      expect(dialog).toContain(t.save);
      expect(dialog).not.toMatch(RAW);
    });

    it.each([arabic, english])(
      "a section shows the guardian's answer for information only ($language)",
      async (given) => {
        const { el, http, tick } = await open('/diagnosis/sections/sec1', given);
        const t = given.translations.diagnosis;
        http
          .expectOne(`${API}/sections/sec1`)
          .flush({ ...section, ...readOnly, isHiddenFromGuardian: true });
        await tick();
        http.expectOne(ITEMS).flush(parentItems);
        await tick();
        const answer = text(el.querySelector('app-parent-answer')!);
        expect(answer).toContain(t.parentItems.answerOf);
        expect(answer).toContain(t.parentItems.informationOnly);
        expect(text(el)).toContain(t.visibility.hidden.section);
        expect(text(el)).not.toMatch(RAW);
      },
    );
  });

  describe('for the guardian', () => {
    it.each([arabic, english])('the diagnosis page has every text ($language)', async (given) => {
      const { el, http, render } = await openMyChild('', given);
      const t = given.translations.diagnosis;
      http.expectOne(`${MY_CHILD}/diagnosis`).flush(childPage);
      await render();
      expect(document.documentElement.dir).toBe(given.dir);
      expect(text(el)).toContain(t.studentPage.title);
      expect(text(el)).toContain(t.myDiagnosis.approvedOn);
      expect(text(el)).not.toMatch(RAW);
    });

    it.each([arabic, english])(
      'an empty diagnosis page has every text ($language)',
      async (given) => {
        const { el, http, render } = await openMyChild('', given);
        const t = given.translations.diagnosis.myDiagnosis;
        http
          .expectOne(`${MY_CHILD}/diagnosis`)
          .flush({ ...childPage, medicalDiagnoses: [], educationalDiagnoses: [] });
        await render();
        expect(text(el)).toContain(t.noMedical);
        expect(text(el)).toContain(t.noEducational);
        expect(text(el)).not.toMatch(RAW);
      },
    );

    const outcomes = [arabic, english].flatMap((given) =>
      OUTCOMES.map((outcome) => ({ ...given, outcome })),
    );
    it.each(outcomes)(
      'an approved diagnosis is in plain words ($language, $outcome)',
      async ({ outcome, ...given }) => {
        const { el, http, render } = await openMyChild('/e1', given);
        const t = given.translations.diagnosis.myDiagnosis;
        const [first] = childDiagnosis.sections;
        http.expectOne(`${MY_CHILD}/educational-diagnoses/e1`).flush({
          ...childDiagnosis,
          outcome,
          sections: [
            {
              ...first,
              items: (['AddToIep', 'Monitor', 'NoAction'] as const)
                .map((decision, n) => ({ ...first.items[0], id: `w${n}`, decision }))
                .concat(first.items.slice(1) as never[]),
            },
          ],
        });
        await render();
        const shown = text(el);
        expect(shown).toContain(t.outcomes[outcome]);
        expect(shown).toContain(t.outOfTen.replace('{{rating}}', '4'));
        for (const says of Object.values(t.howToRead)) expect(shown).toContain(says);
        for (const says of Object.values(t.decisions)) expect(shown).toContain(says);
        expect(shown).not.toMatch(RAW);
      },
    );

    it.each([
      { ...arabic, word: /تشخيص/ },
      { ...english, word: /diagnos/i },
    ])('the questions name no diagnosis ($language)', async ({ word, ...given }) => {
      const { http } = await openMyChild('', given);
      const t = given.translations.diagnosis;
      const fixture = TestBed.createComponent(await DIAGNOSIS_MY_CHILD_CARDS[0].load());
      fixture.componentRef.setInput('studentId', 's1');
      const render = async () => {
        for (let i = 0; i < 2; i++) {
          await new Promise((resolve) => setTimeout(resolve));
          fixture.detectChanges();
        }
      };
      await render();
      const item = {
        itemId: 'i1',
        nameAr: 'يسمي الصور',
        nameEn: 'Names pictures',
        type: 'Rating',
        unit: null,
        rating: 4,
        value: null,
        answer: null,
        note: null,
      };
      http.expectOne(`${MY_CHILD}/parent-items`).flush([
        {
          educationalDiagnosisId: 'e1',
          items: [
            item,
            {
              ...item,
              itemId: 'i2',
              type: 'Quantity',
              unit: { ar: 'دقائق', en: 'minutes' },
              rating: null,
              note: 'x',
            },
            { ...item, itemId: 'i3', type: 'YesNo', rating: null },
          ],
          ratingMeanings: section.ratingMeanings,
          version: 1,
        },
      ]);
      await render();
      const el = fixture.nativeElement as HTMLElement;
      expect(text(el)).toContain(t.myQuestions.intro);
      expect(text(el)).toContain(t.myQuestions.untilFinished);
      expect(text(el)).not.toMatch(RAW);
      expect(text(el)).not.toMatch(word);

      el.querySelector<HTMLElement>('[type=submit]')!.click();
      await render();
      http
        .expectOne(`${MY_CHILD}/parent-items/e1`)
        .flush({ code: 'diagnosis.parent_items.closed' }, { status: 409, statusText: 'Conflict' });
      await render();
      http.expectOne(`${MY_CHILD}/parent-items`).flush([]);
      await render();
      expect(text(el)).toContain(t.errors.parent_items.closed);
      expect(text(el)).not.toMatch(word);
    });

    it.each([
      { ...arabic, asked: 'مطلوب منك', word: /تشخيص/ },
      { ...english, asked: 'Asked of you', word: /diagnos/i },
    ])('the home page names no diagnosis ($language)', async ({ asked, word, ...given }) => {
      await openMyChild('', given);
      const data: HomeData = {
        students: null,
        education: null,
        overview: null,
        children: [
          {
            studentId: 's1',
            fullNameAr: 'هدى',
            fullNameEn: 'Huda',
            studentNumber: 'RA-1',
            branchNameAr: 'الرياض',
            branchNameEn: 'Riyadh',
            gradeNameAr: 'أول',
            gradeNameEn: 'First',
            groupNameAr: null,
            groupNameEn: null,
          },
        ],
        parentItemsToAnswer: [{ studentId: 's1', itemCount: 3 }],
        activitiesToDo: [],
        unopenedReports: [],
        unopenedConversations: [],
        nextSessions: [],
        waitingConversations: 0,
        overviewBranches: [],
        reportsOfWhoLeft: [],
        failed: [],
        myStudents: [],
        uncoveredCareTeams: [],
        appointmentsToDecide: [],
        mySections: [],
        myPendingObjectives: [],
        classAccommodations: [],
        sessionStudents: 0,
        sessionsNeedingAction: { items: [], totalCount: 0 },
        worthALook: [],
        careTeamStudents: { items: [], totalCount: 0 },
      };
      const fixture = TestBed.createComponent(HomeQueue);
      fixture.componentRef.setInput('data', data);
      fixture.componentRef.setInput('tasks', buildTasks(data, new Map()));
      fixture.componentRef.setInput('mode', 'parent');
      await fixture.whenStable();
      const el = fixture.nativeElement as HTMLElement;
      expect(text(el)).toContain(asked);
      expect(text(el)).not.toMatch(RAW);
      expect(text(el)).not.toMatch(word);
    });
  });
});
