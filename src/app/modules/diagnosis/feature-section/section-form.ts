import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  FormRecord,
  Validators,
} from '@angular/forms';
import { ApiError } from '@core';
import { applyDefinitionErrors } from '@shared';
import {
  SCORE_TEXT_MAX,
  SECTION_NOTE_MAX,
  SECTION_TEXT_MAX,
  SectionDetails,
  SectionInput,
  SectionItem,
  ToolResult,
  ToolScore,
  YesNoAnswer,
} from '../data-access/section-models';
import { notAfter, optionalText, requiredText, textOrNull } from '../ui/diagnosis-ui';

export type ScoreForm = FormGroup<{ name: FormControl<string>; value: FormControl<string> }>;

export type ToolForm = FormGroup<{
  toolId: FormControl<string | null>;
  appliedOn: FormControl<string>;
  scores: FormArray<ScoreForm>;
}>;

export type AnswerForm = FormGroup<{
  rating: FormControl<number | null>;
  value: FormControl<number | null>;
  answer: FormControl<YesNoAnswer | null>;
  note: FormControl<string>;
  isNoteInternal: FormControl<boolean>;
}>;

/** The one form of a section. The answers are kept by the id of their item. */
export type SectionForm = FormGroup<{
  observations: FormControl<string>;
  strengths: FormControl<string>;
  needs: FormControl<string>;
  note: FormControl<string>;
  isNoteInternal: FormControl<boolean>;
  tools: FormArray<ToolForm>;
  answers: FormRecord<AnswerForm>;
}>;

const flag = () => new FormControl(false, { nonNullable: true });

export function sectionForm(): SectionForm {
  return new FormGroup({
    observations: optionalText(SECTION_TEXT_MAX),
    strengths: optionalText(SECTION_TEXT_MAX),
    needs: optionalText(SECTION_TEXT_MAX),
    note: optionalText(SECTION_NOTE_MAX),
    isNoteInternal: flag(),
    tools: new FormArray<ToolForm>([]),
    answers: new FormRecord<AnswerForm>({}),
  });
}

export function scoreForm(score?: ToolScore): ScoreForm {
  const text = (value = '') =>
    new FormControl(value, {
      nonNullable: true,
      validators: [requiredText, Validators.maxLength(SCORE_TEXT_MAX)],
    });
  return new FormGroup({ name: text(score?.name), value: text(score?.value) });
}

/** A tool applied; a new one starts with one empty score, because one is needed. `today` is `yyyy-MM-dd`. */
export function toolForm(today: () => string, result?: ToolResult): ToolForm {
  return new FormGroup({
    toolId: new FormControl(result?.tool.id ?? null, Validators.required),
    appliedOn: new FormControl(result?.appliedOn ?? '', {
      nonNullable: true,
      validators: [Validators.required, notAfter(today)],
    }),
    scores: new FormArray((result?.scores ?? [undefined]).map((s) => scoreForm(s))),
  });
}

function answerForm(): AnswerForm {
  const answer = new FormControl<YesNoAnswer | null>(null);
  const note = optionalText(SECTION_NOTE_MAX);
  // On the note, where its field shows it at once.
  note.addValidators(({ value }) =>
    answer.value === 'NotAssessed' && !value.trim()
      ? { api: { code: 'diagnosis.errors.sections.not_assessed_needs_note' } }
      : null,
  );
  answer.valueChanges.subscribe(() => note.updateValueAndValidity());
  return new FormGroup({
    rating: new FormControl<number | null>(null),
    value: new FormControl<number | null>(null),
    answer,
    note,
    isNoteInternal: flag(),
  });
}

/**
 * Puts a section on the form. With `keepTyped`, what the user changed and has not saved stays, and the rest becomes what
 * the section says now. The tools are one list, so they stay or change together.
 */
export function showOnForm(
  form: SectionForm,
  section: SectionDetails,
  today: () => string,
  { keepTyped }: { keepTyped: boolean },
): void {
  const put = <T>(control: AbstractControl<T>, value: T) => {
    if (!(keepTyped && control.dirty)) control.reset(value);
  };
  const c = form.controls;
  put(c.observations, section.observations ?? '');
  put(c.strengths, section.strengths ?? '');
  put(c.needs, section.needs ?? '');
  put(c.note, section.note ?? '');
  put(c.isNoteInternal, section.isNoteInternal);

  if (!(keepTyped && c.tools.dirty)) {
    c.tools.clear();
    for (const tool of section.tools) c.tools.push(toolForm(today, tool));
    c.tools.markAsPristine();
  }

  const onSection = new Set(section.items.map((i) => i.id));
  for (const id of Object.keys(c.answers.controls)) {
    if (!onSection.has(id)) c.answers.removeControl(id);
  }
  for (const item of section.items) {
    if (!c.answers.controls[item.id]) c.answers.addControl(item.id, answerForm());
    const answer = c.answers.controls[item.id].controls;
    put(answer.rating, item.rating);
    put(answer.value, item.value);
    put(answer.answer, item.answer);
    put(answer.note, item.note ?? '');
    put(answer.isNoteInternal, item.isNoteInternal);
  }
  if (!keepTyped) form.markAsPristine();
}

/** The whole form as the API takes it. Call it on a valid form only. */
export function sectionInput(form: SectionForm, items: readonly SectionItem[]): SectionInput {
  const value = form.getRawValue();
  return {
    observations: textOrNull(value.observations),
    strengths: textOrNull(value.strengths),
    needs: textOrNull(value.needs),
    note: textOrNull(value.note),
    isNoteInternal: value.isNoteInternal,
    tools: value.tools.map((t) => ({
      toolId: t.toolId!,
      appliedOn: t.appliedOn,
      scores: t.scores.map((s) => ({ name: s.name.trim(), value: s.value.trim() })),
    })),
    answers: items.map((i) => {
      const answer = value.answers[i.id]!;
      return { itemId: i.id, ...answer, note: textOrNull(answer.note) };
    }),
  };
}

/**
 * Puts the API's field errors on their controls. It names a tool and an answer by its place in what was sent
 * (`answers[2].note`). Answers with the keys of the messages that belong to no control.
 */
export function refuseSection(form: SectionForm, error: ApiError, sent: SectionInput): string[] {
  return refuseAnswers(form, error, sent.answers);
}

/** As `refuseSection`, for any form that keeps its answers by the id of their item. */
export function refuseAnswers(
  form: FormGroup,
  error: ApiError,
  sent: readonly { itemId: string }[],
): string[] {
  const errors = (error.errors ?? []).map((e) => ({
    ...e,
    field: e.field
      .replace(/^answers\[(\d+)\]/, (_, i) => `answers.${sent[Number(i)]?.itemId}`)
      .replace(/\[(\d+)\]/g, '.$1'),
  }));
  return applyDefinitionErrors(form, { ...error, errors });
}

/** Whether an item has an answer. "Not assessed" is one; a note alone is none. */
export function isAnswered(item: Pick<SectionItem, 'rating' | 'value' | 'answer'>): boolean {
  return item.rating !== null || item.value !== null || item.answer !== null;
}
