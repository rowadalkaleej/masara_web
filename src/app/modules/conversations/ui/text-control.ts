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

/** The text of a message, which is required only when there are no files beside it. */
export function messageTextControl(hasFiles: () => boolean): FormControl<string> {
  return new FormControl('', {
    nonNullable: true,
    validators: [
      (control) => (hasFiles() ? null : notBlank(control)),
      Validators.maxLength(TEXT_MAX_LENGTH),
    ],
  });
}

/** A new message's text and the files beside it. */
export function messageControls(): { text: FormControl<string>; files: FormControl<File[]> } {
  const files = new FormControl<File[]>([], { nonNullable: true });
  const text = messageTextControl(() => files.value.length > 0);
  files.valueChanges.subscribe(() => text.updateValueAndValidity());
  return { text, files };
}
