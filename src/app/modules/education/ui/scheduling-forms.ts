import { AbstractControl, ValidationErrors } from '@angular/forms';
import { ApiError } from '@core';
import { inlineApiErrorKey } from '@shared';

/** Refusals with a message of their own here: they come from other modules of the API, whose translations are not loaded. */
const OWN_MESSAGES: Readonly<Record<string, string>> = {
  'organization.branch.inactive': 'branch_inactive',
  'iep.rooms.name_taken': 'room_name_taken',
  'iep.rooms.name_taken_inactive': 'room_name_taken_inactive',
  'iep.absences.not_teacher': 'not_teacher',
  'iep.absences.overlap': 'absence_overlap',
};

/** Keeps a text of either direction whole inside a sentence of the other direction. */
export const isolate = (text: string) => `\u2068${text}\u2069`;

/** The message for a refused change, or null when the error interceptor has already told the user. */
export function schedulingErrorKey(error: ApiError): string | null {
  const own = OWN_MESSAGES[error.code];
  return own ? `education.scheduling.errors.${own}` : inlineApiErrorKey(error);
}

/** A control error that `<app-form-field>` shows with this translation key. */
export function messageError(key: string): ValidationErrors {
  return { api: { code: key } };
}

/** Like `Validators.required`, also for a text of spaces only, as the API checks it. */
export function notBlank(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim() ? null : { required: true };
}
