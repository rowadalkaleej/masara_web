import type { IepFile } from './accommodation-models';
import type { IepEntry, IepPerson } from './models';

/** DTOs of the IEP reviews (`IepReviewMessages.cs` of the API). */

export const REVIEW_DECISIONS = ['Continue', 'Change', 'Stop'] as const;
/** What a review says about a goal. It is a record: it stops no objective. */
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

export interface IepReviewGoal {
  id: string;
  domain: IepEntry;
  subject: IepEntry | null;
}

export interface IepReviewView {
  author: IepPerson;
  text: string;
  writtenAt: string;
  /** Null while it is as it was first written. */
  changedAt: string | null;
  /** The caller wrote it and can change it. */
  canEdit: boolean;
}

export interface IepReview {
  id: string;
  reviewedOn: string;
  /** Of the goals that the IEP had when the review was recorded. */
  decisions: { goal: IepReviewGoal; decision: ReviewDecision }[];
  recommendations: string;
  recordedBy: IepPerson;
  recordedAt: string;
  /** The last one who corrected it. Null while nobody did. */
  correctedBy: IepPerson | null;
  correctedAt: string | null;
  file: IepFile | null;
  /** Those that were replaced, the newest first. Null for who may not open them. */
  earlierFiles: IepFile[] | null;
  /** The first one first. */
  views: IepReviewView[];
  /** The caller corrects it, removes it and attaches a file. */
  canChange: boolean;
  /** The caller is on the care team and has not added a view yet. */
  canAddView: boolean;
}

export interface IepReviews {
  /** The latest day first. */
  items: IepReview[];
  canRecord: boolean;
}

/** What a Supervisor writes in a review. All of it is sent together. */
export interface ReviewValues {
  reviewedOn: string;
  decisions: { goalId: string; decision: ReviewDecision }[];
  recommendations: string;
}
