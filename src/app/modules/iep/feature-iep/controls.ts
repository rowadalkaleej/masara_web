import { FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { wholeNumber } from '@shared';

/** A whole number within the limits of the API. */
export const numberControl = (min: number, max: number, ...rest: ValidatorFn[]) =>
  new FormControl<number | null>(null, [
    ...rest,
    wholeNumber,
    Validators.min(min),
    Validators.max(max),
  ]);

/** A text that has to be written, and how long it can be. */
export const textControl = (max: number) =>
  new FormControl('', {
    nonNullable: true,
    validators: [
      ({ value }) => (value.trim() ? null : { required: true }),
      Validators.maxLength(max),
    ],
  });

type Controls = Record<string, FormControl>;
type ValuesOf<C extends Controls> = ReturnType<FormGroup<C>['getRawValue']>;

/**
 * Shows the newest values, but for what was typed and not saved. The fields of one of the `groups` mean something together:
 * what was typed in one of them keeps the others too.
 */
export function fillUntouched<C extends Controls>(
  form: FormGroup<C>,
  values: ValuesOf<C>,
  groups: readonly (readonly (keyof C & keyof ValuesOf<C>)[])[],
): void {
  for (const group of groups) {
    if (group.some((key) => form.controls[key].dirty)) continue;
    for (const key of group) form.controls[key].reset(values[key]);
  }
}
