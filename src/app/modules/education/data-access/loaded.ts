import { signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, map, of, switchMap } from 'rxjs';

/**
 * Something read from the API that can be read again: its value, or that reading it failed, so that a failure never looks
 * like an empty list. Only the last request counts, and none does once the component is gone. Create it in an injection
 * context; the first `reload()` starts it.
 */
export class Loaded<T> {
  private readonly requests = new Subject<void>();
  /** The last value read, kept while it is read again; null before the first and after a failure. */
  readonly value = signal<T | null>(null);
  readonly loading = signal(true);
  readonly failed = signal(false);

  constructor(read: () => Observable<T>, next?: (value: T) => void) {
    this.requests
      .pipe(
        switchMap(() =>
          read().pipe(
            map((value) => ({ value })),
            catchError(() => of(null)),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((answer) => {
        this.loading.set(false);
        this.failed.set(!answer);
        this.value.set(answer ? answer.value : null);
        if (answer) next?.(answer.value);
      });
  }

  reload(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.requests.next();
  }
}
