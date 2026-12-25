import { CatalogName, PersonRef } from './models';
import { BilingualText, RatingRange, SkillItemType, YesNoAnswer } from './section-models';

/** DTOs of the parent items: the skill items of an educational diagnosis that the guardian is asked to answer. */

/** An answer in the way of the item's type. All null is "I do not know". */
export interface ParentAnswerValue {
  /** A whole number from 0 to 10. */
  rating: number | null;
  value: number | null;
  /** A guardian has no "not assessed": they leave the item empty. */
  answer: Exclude<YesNoAnswer, 'NotAssessed'> | null;
  note: string | null;
}

/** What a guardian answered. For information only: no score, weak point or percentage follows it. */
export interface ParentAnswer extends ParentAnswerValue {
  answeredBy: PersonRef;
  answeredAt: string;
}

export interface ParentItem {
  itemId: string;
  sectionId: string;
  discipline: CatalogName;
  nameAr: string;
  nameEn: string;
  type: SkillItemType;
  unit: BilingualText | null;
  isChosen: boolean;
  answer: ParentAnswer | null;
}

/** The parent items of an educational diagnosis, as staff read them. */
export interface ParentItems {
  /** At least one item is chosen. */
  isOn: boolean;
  /** Supervisors only, until the diagnosis is approved or cancelled. */
  canChoose: boolean;
  askedBy: PersonRef | null;
  askedAt: string | null;
  /** Every item of the sections for whoever may choose, and the chosen or answered ones for everyone else. */
  items: ParentItem[];
  /** Sent back as `If-Match`. */
  version: number;
}

/** An item as the guardian is asked it. It names no discipline, target or staff score. */
export interface Question extends ParentAnswerValue {
  itemId: string;
  nameAr: string;
  nameEn: string;
  type: SkillItemType;
  unit: BilingualText | null;
}

/** The questions of one open diagnosis. All guardians of the child share one set of answers. */
export interface Questions {
  educationalDiagnosisId: string;
  items: Question[];
  ratingMeanings: RatingRange[];
  /** Sent back as `If-Match`. */
  version: number;
}

export type QuestionAnswer = ParentAnswerValue & { itemId: string };

export const PARENT_NOTE_MAX = 2000;
