import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
import { Loaded } from '@shared';
import { Observable, debounceTime, distinctUntilChanged, map, startWith } from 'rxjs';

/** How long typing must pause before the server is asked. */
export const PICKER_DEBOUNCE_MS = 250;

/**
 * What the server finds for the text of a picker, once typing pauses. The first search is for an empty text. Create it in an injection
 * context.
 *
 * @param text Holds what is typed, or the option that was chosen: then nothing is searched.
 * @param search Gives null for a text that is too short.
 */
export function foundByText<T, R>(
  text: FormControl<string | T>,
  search: (term: string) => Observable<R> | null,
): Loaded<R> {
  let term: string | null = '';
  const found = new Loaded(() => (term === null ? null : search(term)));
  text.valueChanges
    .pipe(
      map((v) => (typeof v === 'string' ? v.trim() : null)),
      startWith(''),
      debounceTime(PICKER_DEBOUNCE_MS),
      distinctUntilChanged(),
      takeUntilDestroyed(),
    )
    .subscribe((typed) => {
      term = typed;
      found.value.set(null);
      found.reload();
    });
  return found;
}
