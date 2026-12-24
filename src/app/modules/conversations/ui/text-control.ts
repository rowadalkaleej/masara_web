import { AbstractControl, FormControl, ValidationErrors, Validators } from '@angular/forms';

/** Like `Validators.required`, but spaces alone count as empty, as they do for the API. */
function notBlank(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim() ? null : { required: true };
}

/** A required text of at most `maxLength` characters. */
export function textControl(maxLength: number): FormControl<string> {
  return new FormControl('', {
    nonNullable: true,
    validators: [notBlank, Validators.maxLength(maxLength)],
  });
}
