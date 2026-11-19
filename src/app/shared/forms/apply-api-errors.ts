import { AbstractControl, FormGroup } from '@angular/forms';
import { ApiError, ApiFieldError } from '@core';

/**
 * Puts a `validation.failed` response's field errors on the matching form controls (as an `api` error
 * the form field displays) and returns the errors that matched no control, for a form-level message.
 * Field names are the API's camelCase paths (`nameAr`, `address.city`).
 */
export function applyApiErrors(form: FormGroup, error: ApiError): ApiFieldError[] {
  const unmatched: ApiFieldError[] = [];
  for (const fieldError of error.errors ?? []) {
    const control: AbstractControl | null = form.get(fieldError.field);
    if (control) {
      control.setErrors({ ...(control.errors ?? {}), api: fieldError });
      control.markAsTouched();
    } else {
      unmatched.push(fieldError);
    }
  }
  return unmatched;
}
