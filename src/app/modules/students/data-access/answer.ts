import { ApiError } from '@core';
import { Observable, catchError, map, of, throwError } from 'rxjs';

/** What the API answered: what was asked for, or null when it says that there is nothing here for this person. */
export interface Answer<T> {
  readonly given: T | null;
}

/** Reads it so that a failure with one of these statuses is an answer too. Every other failure stays one. */
export function answered<T>(read: Observable<T>, ...refusals: number[]): Observable<Answer<T>> {
  return read.pipe(
    map((given): Answer<T> => ({ given })),
    catchError((error: ApiError) =>
      refusals.includes(error.status) ? of({ given: null }) : throwError(() => error),
    ),
  );
}

/**
 * For a part of the file of a student that has been read: whether this person may read it depends on their roles in the branch of the
 * student, which only the API knows. It answers as if the student were not there.
 */
export function ifAllowed<T>(read: Observable<T>): Observable<Answer<T>> {
  return answered(read, 403, 404);
}
