import { Signal, signal } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { ApiError } from '@core';
import { applyDefinitionErrors } from '@shared';
import { Observable } from 'rxjs';
import { studentsErrorKey } from './student-ui';

export interface FormSender {
  readonly busy: Signal<boolean>;
  /** The key of why it was refused, for what no field says itself. */
  readonly error: Signal<string | null>;
  /** Sends when the form is right and nothing is on its way. `request` is made only then. */
  send(request: () => Observable<unknown>, done: () => void, refused?: (e: ApiError) => void): void;
}

/** Sends the form of a dialog, and shows on it why the API refused. */
export function formSender(form: FormGroup): FormSender {
  const busy = signal(false);
  const error = signal<string | null>(null);
  return {
    busy,
    error,
    send: (request, done, refused) => {
      form.markAllAsTouched();
      if (form.invalid || busy()) return;
      busy.set(true);
      error.set(null);
      request().subscribe({
        next: done,
        error: (e: ApiError) => {
          busy.set(false);
          error.set(
            e.code === 'validation.failed'
              ? (applyDefinitionErrors(form, e)[0] ?? null)
              : studentsErrorKey(e),
          );
          refused?.(e);
        },
      });
    },
  };
}
