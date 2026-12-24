import { AbstractControl, FormControl, ValidationErrors, Validators } from '@angular/forms';
import { TEXT_MAX_LENGTH } from '../data-access/models';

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

/** A message's text and the files beside it: the text is required only when there are no files. */
export function messageControls(): { text: FormControl<string>; files: FormControl<File[]> } {
  const files = new FormControl<File[]>([], { nonNullable: true });
  const text = new FormControl('', {
    nonNullable: true,
    validators: [
      (control) => (files.value.length ? null : notBlank(control)),
      Validators.maxLength(TEXT_MAX_LENGTH),
    ],
  });
  files.valueChanges.subscribe(() => text.updateValueAndValidity());
  return { text, files };
}
