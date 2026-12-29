import { Injector, afterNextRender } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, FormRecord } from '@angular/forms';
import { ApiError, ApiFieldError } from '@core';
import { applyDefinitionErrors } from '@shared';
import { ProposedDecision, SectionItem } from '../data-access/section-models';

/** The form of a decision for one skill item, proposed or confirmed. */
export type ProposalForm = FormGroup<{
  /** Null while nothing is proposed. */
  decision: FormControl<ProposedDecision | null>;
  priority: FormControl<number | null>;
  note: FormControl<string>;
  isNoteInternal: FormControl<boolean>;
}>;

/** Whether an item has an answer. "Not assessed" is one; a note alone is none. */
export function isAnswered(item: Pick<SectionItem, 'rating' | 'value' | 'answer'>): boolean {
  return item.rating !== null || item.value !== null || item.answer !== null;
}

/** Leaves only the entries of these ids on the form, and adds the missing ones. */
export function syncRecord<T extends AbstractControl>(
  record: FormRecord<T>,
  ids: readonly string[],
  create: () => T,
): void {
  for (const id of Object.keys(record.controls)) {
    if (!ids.includes(id)) record.removeControl(id);
  }
  for (const id of ids) {
    if (!record.controls[id]) record.addControl(id, create());
  }
}

/** Puts a loaded value on a field. With `keepTyped`, what the user changed and has not saved stays. */
export function putter(keepTyped: boolean): <T>(control: AbstractControl<T>, value: T) => void {
  return (control, value) => {
    if (!(keepTyped && control.dirty)) control.reset(value);
  };
}

/**
 * The API's field errors on the paths of the form. The API names an entry of `list` by its place in what was sent
 * (`answers[2].note`), the form by the id of its item, at `pathOf`.
 */
export function fieldsById(
  error: ApiError,
  list: string,
  sent: readonly { itemId: string }[],
  pathOf = (itemId: string) => `${list}.${itemId}`,
): ApiFieldError[] {
  const place = new RegExp(`^${list}\\[(\\d+)\\]`);
  return (error.errors ?? []).map((e) => ({
    ...e,
    field: e.field.replace(place, (_, n) => pathOf(sent[Number(n)]?.itemId ?? '')),
  }));
}

/**
 * Puts the API's field errors on a form that keeps its answers by the id of their item. Answers with the keys of the
 * messages that belong to no control.
 */
export function refuseAnswers(
  form: FormGroup,
  error: ApiError,
  sent: readonly { itemId: string }[],
): string[] {
  const errors = fieldsById(error, 'answers', sent).map((e) => ({
    ...e,
    field: e.field.replace(/\[(\d+)\]/g, '.$1'),
  }));
  return applyDefinitionErrors(form, { ...error, errors });
}

/** Leads to the first field with an error once it is drawn: it can be far from the button that was pressed. */
export function focusFirstInvalid(host: HTMLElement, injector: Injector): void {
  afterNextRender(
    () => {
      const field = host.querySelector<HTMLElement>(
        'input.ng-invalid, textarea.ng-invalid, mat-select.ng-invalid, app-definition-picker.ng-invalid input, app-date-field.ng-invalid input',
      );
      field?.focus();
      field?.scrollIntoView?.({ block: 'center' });
    },
    { injector },
  );
}
