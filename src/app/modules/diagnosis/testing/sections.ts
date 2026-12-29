import { EducationalDiagnosis } from '../data-access/models';
import {
  SectionCandidate,
  SectionChecklist,
  SectionDetails,
  SectionItem,
  SectionSummary,
} from '../data-access/section-models';

export const API = '/api/v1/diagnosis';

export const sara = { id: 'u1', fullName: 'سارة', fullNameEn: 'Sara' };
export const mona = { id: 'u2', fullName: 'منى', fullNameEn: 'Mona' };
export const student = {
  id: 's1',
  studentNumber: 'RA-1',
  fullNameAr: 'طالب',
  fullNameEn: 'Student',
  status: 'Active',
  branchId: 'b1',
};
export const speech = { id: 'c1', code: 'SPEECH', nameAr: 'النطق', nameEn: 'Speech' };
export const motor = { id: 'c2', code: 'MOTOR', nameAr: 'الحركة', nameEn: 'Motor' };

export const openSection: SectionSummary = {
  id: 'sec1',
  discipline: speech,
  state: 'Open',
  assignee: mona,
  needsReassign: false,
  isFromOutsideReport: false,
  answered: 2,
  itemCount: 5,
  returnReason: null,
  signedBy: null,
  signedAt: null,
  canFill: true,
  isHiddenFromGuardian: false,
};

/** As a Supervisor reads it. */
export const diagnosis: EducationalDiagnosis = {
  id: 'e1',
  student,
  purpose: 'FirstDiagnosis',
  state: 'InProgress',
  referralId: 'r1',
  startedBy: sara,
  startedAt: '2026-03-05T08:00:00Z',
  consent: null,
  earlierConsents: [],
  tellGuardian: null,
  tellGuardianBy: null,
  tellGuardianAt: null,
  submittedAt: null,
  cancelledBy: null,
  cancelledAt: null,
  cancelReason: null,
  weakPointLine: 7,
  isLineOverridden: false,
  isHiddenFromGuardian: false,
  canHide: false,
  sections: [openSection],
  canEdit: true,
  canApprove: false,
  result: null,
  previousDiagnosisId: null,
  newlyLinked: null,
  version: 7,
};

export const huda: SectionCandidate = {
  user: { id: 'u4', fullName: 'هدى', fullNameEn: 'Huda' },
  specializations: [speech],
  matches: true,
  isMember: true,
};
export const ali: SectionCandidate = {
  user: { id: 'u5', fullName: 'علي', fullNameEn: 'Ali' },
  specializations: [],
  matches: false,
  isMember: false,
};

export const language = { id: 'a1', code: 'LANG', nameAr: 'اللغة', nameEn: 'Language' };
export const voice = { id: 'a2', code: 'VOICE', nameAr: 'الصوت', nameEn: 'Voice' };

const item: SectionItem = {
  id: 'i1',
  skillItemId: 'k1',
  nameAr: 'يسمي الصور',
  nameEn: 'Names pictures',
  type: 'Rating',
  skillArea: language,
  unit: null,
  target: null,
  direction: null,
  rating: null,
  value: null,
  answer: null,
  note: null,
  isNoteInternal: false,
  ageFromMonths: null,
  ageToMonths: null,
  isAboveAge: false,
  checklistId: null,
  checklistSection: null,
  isWeakPoint: false,
  proposal: null,
  decision: null,
  earlier: null,
  sessionResults: null,
};
export const ratingItem: SectionItem = { ...item, rating: 7 };
export const quantityItem: SectionItem = {
  ...item,
  id: 'i2',
  skillItemId: 'k2',
  nameAr: 'يركز',
  nameEn: 'Keeps attention',
  type: 'Quantity',
  skillArea: voice,
  unit: { ar: 'دقائق', en: 'minutes' },
  target: 15,
  direction: 'HigherIsBetter',
};
export const yesNoItem: SectionItem = {
  ...item,
  id: 'i3',
  skillItemId: 'k3',
  nameAr: 'يلتفت لاسمه',
  nameEn: 'Turns to their name',
  type: 'YesNo',
};

export const iqTest = { id: 't1', code: 'IQ', nameAr: 'اختبار ذكاء', nameEn: 'IQ test' };
export const audiogram = { id: 't2', code: 'AUD', nameAr: 'تخطيط سمع', nameEn: 'Audiogram' };

/** An open section, as the member who fills it reads it. */
export const section: SectionDetails = {
  id: 'sec1',
  educationalDiagnosisId: 'e1',
  diagnosisState: 'InProgress',
  student,
  discipline: speech,
  state: 'Open',
  assignee: mona,
  assignedAt: '2026-03-06T08:00:00Z',
  needsReassign: false,
  returnReason: null,
  returnedBy: null,
  returnedAt: null,
  signedBy: null,
  signedAt: null,
  outsideReport: null,
  observations: 'Observed',
  strengths: 'Strong',
  needs: 'Needed',
  note: null,
  isNoteInternal: false,
  tools: [{ tool: iqTest, appliedOn: '2026-03-01', scores: [{ name: 'Total', value: '85' }] }],
  items: [ratingItem, quantityItem, yesNoItem],
  ratingMeanings: [
    { from: 0, to: 0, nameAr: 'لا يظهر', nameEn: 'Not shown' },
    { from: 1, to: 3, nameAr: 'مساعدة كاملة', nameEn: 'Full help' },
    { from: 4, to: 6, nameAr: 'مساعدة جزئية', nameEn: 'Partial help' },
    { from: 7, to: 9, nameAr: 'مع التذكير', nameEn: 'With reminders' },
    { from: 10, to: 10, nameAr: 'مستقل', nameEn: 'Independent' },
  ],
  earlierRatingMeanings: null,
  checklists: [],
  skillAreas: [],
  weakPointLine: 7,
  defaultProposals: [],
  canFill: true,
  canEditItems: false,
  canReturn: false,
  canAssign: false,
  canCompleteFromOutsideReport: false,
  canOpenOutsideReport: true,
  isHiddenFromGuardian: false,
  version: 4,
};

const listening = { ar: 'الاستماع', en: 'Listening' };
const speaking = { ar: 'التحدث', en: 'Speaking' };

export const speechChecklist: SectionChecklist = {
  checklistId: 'cl1',
  name: { ar: 'تقييم النطق', en: 'Speech assessment' },
  versionNumber: 2,
  addedBy: mona,
  addedAt: '2026-03-07T08:00:00Z',
  sections: [
    { name: listening, percentage: 66.6666 },
    { name: speaking, percentage: null },
  ],
};

/** An item of `speechChecklist`. */
const checklistItem = (n: number, rest: Partial<SectionItem> = {}): SectionItem => ({
  ...yesNoItem,
  id: `c${n}`,
  skillItemId: `ck${n}`,
  nameAr: `بند ${n}`,
  nameEn: `Item ${n}`,
  ageFromMonths: 12,
  ageToMonths: 24,
  checklistId: 'cl1',
  checklistSection: listening,
  ...rest,
});

/** With a checklist: two items for the student's age in one section, and one for it and one above it in the other. */
export const withChecklist: SectionDetails = {
  ...section,
  items: [
    ratingItem,
    checklistItem(1, { answer: 'Yes' }),
    checklistItem(2),
    checklistItem(3, { checklistSection: speaking, skillArea: voice }),
    checklistItem(4, {
      checklistSection: speaking,
      skillArea: voice,
      ageFromMonths: 144,
      ageToMonths: 156,
      isAboveAge: true,
    }),
  ],
  checklists: [speechChecklist],
  skillAreas: [
    { skillArea: language, percentage: 12.4 },
    { skillArea: voice, percentage: null },
  ],
};

/** With a checklist of 100 yes or no items for the student's age, none answered. */
export const longChecklist: SectionDetails = {
  ...withChecklist,
  items: Array.from({ length: 100 }, (_, n) =>
    checklistItem(n + 1, { checklistSection: n < 50 ? listening : speaking }),
  ),
};

/** A section nobody who reads it may change. */
export const readOnly = {
  canFill: false,
  canEditItems: false,
  canReturn: false,
  canAssign: false,
  canCompleteFromOutsideReport: false,
};

/** Types into a field. */
export function type(field: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  field.value = value;
  field.dispatchEvent(new Event('input'));
}

/** Chooses a file in a file input. */
export function chooseFile(input: HTMLInputElement, file: File): void {
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change'));
}

/** Chooses the option with this text in a `mat-select`. */
export async function choose(
  select: HTMLElement,
  text: string,
  render: () => Promise<void>,
): Promise<void> {
  (select.querySelector<HTMLElement>('.mat-mdc-select-trigger') ?? select).click();
  await render();
  [...document.querySelectorAll<HTMLElement>('mat-option')]
    .find((o) => o.textContent!.includes(text))!
    .click();
  await render();
}
