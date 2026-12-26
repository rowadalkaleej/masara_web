import { DiagnosisReview, ReviewItem } from '../data-access/review-models';
import { Proposal } from '../data-access/section-models';
import { openDiagnosis } from './open-diagnosis';
import { API, language, mona, motor, speech, student, type, voice } from './sections';

export const DIAGNOSIS = `${API}/educational-diagnoses/e1`;
export const REVIEW = `${DIAGNOSIS}/review`;
export const APPROVE = `${DIAGNOSIS}/approve`;
const T = 'diagnosis.approval';
export const SUPERVISOR = { isHeadSupervisor: true, supervisorBranches: [] };

export const autism = {
  id: 'c1',
  code: 'ASD',
  nameAr: 'اضطراب طيف التوحد',
  nameEn: 'Autism spectrum',
};
const sensory = { id: 'c2', code: 'SENS', nameAr: 'حسي', nameEn: 'Sensory' };

export const proposal: Proposal = {
  decision: 'AddToIep',
  priority: 1,
  note: 'Seen at home',
  isNoteInternal: true,
  proposedBy: mona,
  proposedAt: '2026-03-09T08:00:00Z',
};
export const naming: ReviewItem = {
  itemId: 'i1',
  nameAr: 'يسمي الصور',
  nameEn: 'Names pictures',
  type: 'Rating',
  skillArea: language,
  unit: null,
  target: null,
  direction: null,
  rating: 4,
  value: null,
  answer: null,
  isWeakPoint: true,
  isStrength: false,
  proposal,
};
const attention: ReviewItem = {
  ...naming,
  itemId: 'i2',
  nameAr: 'يركز',
  nameEn: 'Keeps attention',
  type: 'Quantity',
  skillArea: voice,
  unit: { ar: 'دقائق', en: 'minutes' },
  target: 15,
  direction: 'HigherIsBetter',
  rating: null,
  value: 9.5,
  proposal: { ...proposal, decision: 'Monitor', priority: 2, note: null, isNoteInternal: false },
};
/** It became a weak point after the section was signed, because the line changed. */
export const undecided: ReviewItem = {
  ...naming,
  itemId: 'i3',
  nameAr: 'يقلد الأصوات',
  nameEn: 'Imitates sounds',
  rating: 7,
  proposal: null,
};
export const strength: ReviewItem = {
  ...naming,
  itemId: 'i4',
  nameAr: 'يقفز',
  nameEn: 'Jumps',
  type: 'YesNo',
  rating: null,
  answer: 'Yes',
  isWeakPoint: false,
  isStrength: true,
  proposal: { ...proposal, priority: null, note: null, isNoteInternal: false },
};

export const review: DiagnosisReview = {
  id: 'e1',
  version: 11,
  student,
  weakPointLine: 8,
  medicalCategories: [autism, sensory],
  sections: [
    {
      sectionId: 'sec1',
      discipline: speech,
      signedBy: mona,
      signedAt: '2026-03-09T08:00:00Z',
      isFromOutsideReport: false,
      strengths: 'Likes stories',
      needs: 'Longer sentences',
      items: [naming, attention, undecided],
    },
    {
      sectionId: 'sec2',
      discipline: motor,
      signedBy: mona,
      signedAt: '2026-03-10T08:00:00Z',
      isFromOutsideReport: true,
      strengths: null,
      needs: null,
      items: [strength],
    },
  ],
};
/** Every item of it has a proposal that can be confirmed as it is. */
export const decided: DiagnosisReview = {
  ...review,
  sections: [{ ...review.sections[0], items: [naming, attention] }, review.sections[1]],
};

/** Opens the review of the diagnosis `e1` for a Supervisor. `null` leaves the request unanswered. */
export async function openReview(answer: DiagnosisReview | null = review) {
  const opened = await openDiagnosis('/diagnosis/educational-diagnoses/e1/review', [], SUPERVISOR);
  const { http, el, render, requestTo } = opened;
  if (answer) {
    http.expectOne(REVIEW).flush(answer);
    await render();
  }
  const row = (id: string) => el.querySelector<HTMLElement>(`[data-item="${id}"]`)!;
  /** The choices of a group of radio buttons, by the last part of their translation key. */
  const choices = (group: HTMLElement) =>
    [...group.querySelectorAll<HTMLInputElement>('input[type=radio]')].map((input) => ({
      input,
      text: input.parentElement!.textContent!.trim().split('.').at(-1)!,
    }));
  const pick = async (group: HTMLElement, text: string) => {
    choices(group)
      .find((c) => c.text === text)!
      .input.click();
    await render();
  };
  const field = <E extends HTMLElement = HTMLInputElement>(selector: string) =>
    el.querySelector<E>(selector)!;
  return {
    ...opened,
    row,
    options: (id: string) => choices(row(id)).map((c) => c.text),
    field,
    decided: (id: string) => choices(row(id)).find((c) => c.input.checked)?.text ?? null,
    priority: (id: string) => row(id).querySelector<HTMLInputElement>('input[type=number]')!,
    decide: (id: string, decision: string) => pick(row(id), decision),
    write: async (target: HTMLInputElement | HTMLTextAreaElement, value: string) => {
      type(target, value);
      await render();
    },
    outcome: (outcome: string) => pick(field('#approval-outcome'), outcome),
    /** Finds a category of the catalog and picks it. */
    category: async (name = 'اضطراب طيف التوحد') => {
      const input = field('#approval-category');
      input.dispatchEvent(new Event('focusin'));
      const lookup = await requestTo('/api/v1/catalog/medical-categories/lookup');
      lookup.flush([
        {
          ...autism,
          type: 'catalog.medical_category',
          parentId: null,
          sequence: 1,
          isActive: true,
          isEffectivelyActive: true,
        },
      ]);
      await render();
      [...document.querySelectorAll<HTMLElement>('mat-option')]
        .find((o) => o.textContent!.includes(name))!
        .click();
      await render();
    },
    approve: async () => {
      opened.button(`${T}.approve`, field('.bar'))!.click();
      await render();
    },
    alerts: () =>
      [...el.querySelectorAll('[role=alert]')].map((a) => a.textContent!.trim()).join(' | '),
  };
}
