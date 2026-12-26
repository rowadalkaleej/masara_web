import { CatalogName, Degree, Outcome, PersonRef, StudentRef } from './models';
import { Proposal, ProposalInput, SectionItem } from './section-models';

/** DTOs of the one review in which a Supervisor approves an educational diagnosis. */

/** An item to decide: a weak point, or a strength that was proposed for the IEP. */
export interface ReviewItem extends Pick<
  SectionItem,
  | 'nameAr'
  | 'nameEn'
  | 'type'
  | 'skillArea'
  | 'unit'
  | 'target'
  | 'direction'
  | 'rating'
  | 'value'
  | 'answer'
  | 'isWeakPoint'
> {
  itemId: string;
  /** Neither this nor a weak point: it is above the student's age since the birth date was corrected. */
  isStrength: boolean;
  /** Null when it became a weak point after its section was signed. */
  proposal: Proposal | null;
}

export interface ReviewSection {
  sectionId: string;
  discipline: CatalogName;
  signedBy: PersonRef;
  signedAt: string;
  isFromOutsideReport: boolean;
  strengths: string | null;
  needs: string | null;
  /** By priority, then those without a proposal. */
  items: ReviewItem[];
}

export interface DiagnosisReview {
  id: string;
  /** Of the educational diagnosis. Sent back as `If-Match` with the approval. */
  version: number;
  student: StudentRef;
  weakPointLine: number;
  /** Of the Current medical diagnoses. A hint only. */
  medicalCategories: CatalogName[];
  sections: ReviewSection[];
}

/** The whole review: nothing of it is stored before it is sent. */
export interface ApprovalInput {
  categoryId: string;
  degree: Degree | null;
  recommendations: string | null;
  outcome: Outcome;
  /** `yyyy-MM-dd`. Only with `UnderObservation`. */
  reviewDate: string | null;
  /** Exactly one for every item of the review. */
  decisions: ProposalInput[];
}

export const APPROVAL_RECOMMENDATIONS_MAX = 8000;
