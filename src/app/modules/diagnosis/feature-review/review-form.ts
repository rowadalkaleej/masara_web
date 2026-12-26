import { FormControl, FormGroup, FormRecord, ValidatorFn, Validators } from '@angular/forms';
import { ApiError } from '@core';
import { applyDefinitionErrors, wholeNumber } from '@shared';
import { Degree, Outcome } from '../data-access/models';
import {
  APPROVAL_RECOMMENDATIONS_MAX,
  ApprovalInput,
  DiagnosisReview,
  ReviewItem,
} from '../data-access/review-models';
import {
  PRIORITY_MAX,
  PROPOSED_DECISIONS,
  ProposedDecision,
  SECTION_NOTE_MAX,
} from '../data-access/section-models';
import { notBefore, optionalText, textOrNull } from '../ui/diagnosis-ui';
import { ProposalForm, fieldsById, putter, syncRecord } from '../ui/item-forms';

/** The one form of the review. The decisions are kept by the id of their item. */
export type ReviewForm = FormGroup<{
  decisions: FormRecord<ProposalForm>;
  categoryId: FormControl<string | null>;
  degree: FormControl<Degree | null>;
  recommendations: FormControl<string>;
  outcome: FormControl<Outcome | null>;
  /** Disabled unless the outcome is `UnderObservation`, so that it holds back no other one. */
  reviewDate: FormControl<string>;
}>;

export function reviewForm(today: () => string): ReviewForm {
  const outcome = new FormControl<Outcome | null>(null, Validators.required);
  const reviewDate = new FormControl(
    { value: '', disabled: true },
    { nonNullable: true, validators: notBefore(today) },
  );
  outcome.valueChanges.subscribe((value) =>
    value === 'UnderObservation' ? reviewDate.enable() : reviewDate.disable(),
  );
  return new FormGroup({
    decisions: new FormRecord<ProposalForm>({}),
    categoryId: new FormControl<string | null>(null, Validators.required),
    degree: new FormControl<Degree | null>(null),
    recommendations: optionalText(APPROVAL_RECOMMENDATIONS_MAX),
    outcome,
    reviewDate,
  });
}

/**
 * What can be decided for an item. A strength is added to the IEP or left alone; there is nothing to monitor. An item that
 * is neither a weak point nor a strength is left alone.
 */
export function decisionsFor({ isWeakPoint, isStrength }: ReviewItem): readonly ProposedDecision[] {
  if (isWeakPoint) return PROPOSED_DECISIONS;
  return isStrength ? PROPOSED_DECISIONS.filter((d) => d !== 'Monitor') : ['NoAction'];
}

/** The proposed decision when it can be confirmed as it is. A weak point that is one no longer may not be monitored. */
export function confirmable(item: ReviewItem): ProposedDecision | null {
  const proposed = item.proposal?.decision;
  return proposed && decisionsFor(item).includes(proposed) ? proposed : null;
}

/** Why the Supervisor chooses the decision of an item that has none to confirm. The key of a text. */
export function reasonToChoose({ isWeakPoint, isStrength, proposal }: ReviewItem): string {
  if (!isWeakPoint && !isStrength) return 'aboveAge';
  return proposal ? 'noLongerFits' : 'noProposal';
}

/** A weak point that something is done about needs a priority. */
export function needsPriority(item: ReviewItem, form: ProposalForm): boolean {
  return item.isWeakPoint && form.controls.decision.value !== 'NoAction';
}

function decisionForm(): ProposalForm {
  const decision = new FormControl<ProposedDecision | null>(null, Validators.required);
  const priority = new FormControl<number | null>(null);
  decision.valueChanges.subscribe(() => priority.updateValueAndValidity());
  return new FormGroup({
    decision,
    priority,
    note: optionalText(SECTION_NOTE_MAX),
    isNoteInternal: new FormControl(false, { nonNullable: true }),
  });
}

export const itemsOf = (review: DiagnosisReview): ReviewItem[] =>
  review.sections.flatMap((s) => s.items);

/** Puts the proposals on the form as the starting point. What the Supervisor changed stays, while its item does. */
export function showReview({ controls }: ReviewForm, review: DiagnosisReview): void {
  const record = controls.decisions;
  const items = itemsOf(review);
  syncRecord(
    record,
    items.map((i) => i.itemId),
    decisionForm,
  );
  const put = putter(true);
  for (const item of items) {
    const form = record.controls[item.itemId]!;
    const { decision, priority, note, isNoteInternal } = form.controls;
    const required: ValidatorFn = (control) =>
      needsPriority(item, form) ? Validators.required(control) : null;
    priority.setValidators([
      required,
      wholeNumber,
      Validators.min(1),
      Validators.max(PRIORITY_MAX),
    ]);
    put(decision, confirmable(item));
    // Chosen while the item was still a weak point.
    if (decision.value && !decisionsFor(item).includes(decision.value)) decision.setValue(null);
    put(priority, item.proposal?.priority ?? null);
    put(note, item.proposal?.note ?? '');
    put(isNoteInternal, item.proposal?.isNoteInternal ?? false);
    priority.updateValueAndValidity();
  }
}

/** The review as the API takes it. Call it on a valid form only. */
export function approvalInput(form: ReviewForm, review: DiagnosisReview): ApprovalInput {
  const { decisions, ...result } = form.getRawValue();
  const outcome = result.outcome!;
  return {
    categoryId: result.categoryId!,
    degree: result.degree,
    recommendations: textOrNull(result.recommendations),
    outcome,
    reviewDate: outcome === 'UnderObservation' ? textOrNull(result.reviewDate) : null,
    decisions: itemsOf(review).map(({ itemId }) => {
      const { decision, note, ...rest } = decisions[itemId]!;
      return { itemId, ...rest, decision: decision!, note: textOrNull(note) };
    }),
  };
}

/** The field that a refusal of the API is about. */
const FIELD_OF: Record<string, string> = {
  'diagnosis.educational_diagnoses.category_required': 'categoryId',
  'diagnosis.educational_diagnoses.category_not_offered': 'categoryId',
  'diagnosis.educational_diagnoses.outcome_required': 'outcome',
  'diagnosis.educational_diagnoses.review_date_not_allowed': 'reviewDate',
  'diagnosis.educational_diagnoses.review_date_in_past': 'reviewDate',
};

/** Whether a refusal is about what the Supervisor filled in, so that they can put it right on the form. */
export function isAboutForm(error: ApiError): boolean {
  return error.code === 'validation.failed' || error.code in FIELD_OF;
}

/**
 * Puts the API's refusal on its fields. It names a decision by its place in what was sent. Answers with the keys of the
 * messages that belong to no field.
 */
export function refuseReview(form: ReviewForm, error: ApiError, sent: ApprovalInput): string[] {
  const errors =
    error.code in FIELD_OF
      ? [{ field: FIELD_OF[error.code], code: error.code }]
      : fieldsById(error, 'decisions', sent.decisions);
  return applyDefinitionErrors(form, { ...error, errors });
}
