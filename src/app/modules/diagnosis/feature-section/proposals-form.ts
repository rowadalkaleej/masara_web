import { AbstractControl, FormControl, FormGroup, FormRecord, Validators } from '@angular/forms';
import { ApiError } from '@core';
import { applyDefinitionErrors, wholeNumber } from '@shared';
import {
  PRIORITY_MAX,
  ProposalInput,
  ProposedDecision,
  SECTION_NOTE_MAX,
  SectionDetails,
  SectionItem,
} from '../data-access/section-models';
import { optionalText, textOrNull } from '../ui/diagnosis-ui';
import { isAnswered } from './section-form';

export type ProposalForm = FormGroup<{
  /** Null while nothing is proposed. */
  decision: FormControl<ProposedDecision | null>;
  priority: FormControl<number | null>;
  note: FormControl<string>;
  isNoteInternal: FormControl<boolean>;
}>;

/**
 * What is proposed for the items of a section, by the id of the item. The page keeps it apart from the review, so that
 * nothing chosen is lost when the review closes without a signature.
 */
export type ProposalsForm = FormGroup<{
  weakPoints: FormRecord<ProposalForm>;
  strengths: FormRecord<ProposalForm>;
}>;

export function proposalsForm(): ProposalsForm {
  return new FormGroup({
    weakPoints: new FormRecord<ProposalForm>({}),
    strengths: new FormRecord<ProposalForm>({}),
  });
}

/** The weak points: those the API has a proposal for in its order, then the others in the order of the section. */
export function weakPointsOf({ items, defaultProposals }: SectionDetails): SectionItem[] {
  const weak = items.filter((i) => i.isWeakPoint);
  const ordered = defaultProposals.flatMap((p) => weak.find((i) => i.id === p.itemId) ?? []);
  return [...ordered, ...weak.filter((i) => !ordered.includes(i))];
}

/** The items that can be proposed as a strength: judged, for the student's age, and no weak point. */
export function strengthsOf({ items }: SectionDetails): SectionItem[] {
  return items.filter(
    (i) => isAnswered(i) && i.answer !== 'NotAssessed' && !i.isWeakPoint && !i.isAboveAge,
  );
}

/** A strength needs neither a decision nor a priority. */
function proposalForm(isWeakPoint: boolean): ProposalForm {
  const required = isWeakPoint ? [Validators.required] : [];
  return new FormGroup({
    decision: new FormControl<ProposedDecision | null>(null, required),
    priority: new FormControl<number | null>(null, [
      ...required,
      wholeNumber,
      Validators.min(1),
      Validators.max(PRIORITY_MAX),
    ]),
    note: optionalText(SECTION_NOTE_MAX),
    isNoteInternal: new FormControl(false, { nonNullable: true }),
  });
}

/** Leaves only the forms of these items, and adds the missing ones. */
function match(
  record: FormRecord<ProposalForm>,
  items: readonly SectionItem[],
  isWeakPoint: boolean,
): void {
  const ids = new Set(items.map((i) => i.id));
  for (const id of Object.keys(record.controls)) {
    if (!ids.has(id)) record.removeControl(id);
  }
  for (const id of ids) {
    if (!record.controls[id]) record.addControl(id, proposalForm(isWeakPoint));
  }
}

/**
 * Puts the starting point of the review on the form: what an earlier signing proposed, or else what the API suggests.
 * What the user chose and has not signed stays.
 */
export function showProposals(form: ProposalsForm, section: SectionDetails): void {
  const { weakPoints, strengths } = form.controls;
  const put = <T>(control: AbstractControl<T>, value: T) => {
    if (!control.dirty) control.reset(value);
  };
  const start = (
    { controls: c }: ProposalForm,
    from: Partial<ProposalInput> | null | undefined,
    priority: number | null = null,
  ) => {
    put(c.decision, from?.decision ?? null);
    put(c.priority, from?.priority ?? priority);
    put(c.note, from?.note ?? '');
    put(c.isNoteInternal, from?.isNoteInternal ?? false);
  };

  const weak = weakPointsOf(section);
  match(weakPoints, weak, true);
  for (const { id, proposal } of weak) {
    const suggested = section.defaultProposals.find((p) => p.itemId === id);
    start(weakPoints.controls[id]!, proposal ?? suggested, suggested?.priority);
  }

  const strong = strengthsOf(section);
  match(strengths, strong, false);
  for (const { id, proposal } of strong) {
    start(strengths.controls[id]!, proposal?.decision === 'AddToIep' ? proposal : null);
  }
}

/** Forgets what was chosen. */
export function clearProposals({ controls }: ProposalsForm): void {
  match(controls.weakPoints, [], true);
  match(controls.strengths, [], false);
  controls.weakPoints.markAsPristine();
  controls.strengths.markAsPristine();
}

/** The proposals as the API takes them. Call it on a valid form only. */
export function proposalsInput(form: ProposalsForm, section: SectionDetails): ProposalInput[] {
  const { weakPoints, strengths } = form.getRawValue();
  return [
    ...weakPointsOf(section).map(({ id }) => ({ itemId: id, ...weakPoints[id]! })),
    ...strengthsOf(section).map(({ id }) => ({ itemId: id, ...strengths[id]! })),
  ].flatMap(({ decision, note, ...rest }) =>
    decision ? { ...rest, decision, note: textOrNull(note) } : [],
  );
}

/**
 * Puts the API's field errors on their controls. It names a proposal by its place in what was sent. Answers with the
 * keys of the messages that belong to no control.
 */
export function refuseProposals(
  form: ProposalsForm,
  error: ApiError,
  sent: readonly ProposalInput[],
): string[] {
  const errors = (error.errors ?? []).map((e) => ({
    ...e,
    field: e.field.replace(/^proposals\[(\d+)\]/, (_, n) => {
      const id = sent[Number(n)]?.itemId ?? '';
      return `${id in form.controls.weakPoints.controls ? 'weakPoints' : 'strengths'}.${id}`;
    }),
  }));
  return applyDefinitionErrors(form, { ...error, errors });
}
