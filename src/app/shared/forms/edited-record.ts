import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { ApiError, openNotFound } from '@core';
import { Observable } from 'rxjs';
import { focusAfterRemoval } from '../ui/removal-focus/removal-focus';

/**
 * The record that a form changes, read before there is a form: nobody fills in, or saves, what the answer would replace. Create
 * it in an injection context. The form of a new record is `ready` at once; for another one call `load()`, also when somebody
 * else has saved it meanwhile. Its template, under the one title of the page:
 *
 * ```html
 * @switch (record.state()) {
 *   @case ('loading') { <app-skeleton kind="form" /> }
 *   @case ('failed') { <app-load-failed data-removes (retry)="record.load()" /> }
 *   @default { <form data-removes>…</form> }
 * }
 * ```
 *
 * A record that is not there opens "Page not found". With `data-removes` whoever is on a part that goes away gets to the title.
 */
export class EditedRecord<T> {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly current = signal<'loading' | 'failed' | 'ready'>('ready');
  readonly state = this.current.asReadonly();

  constructor(
    private readonly read: () => Observable<T>,
    private readonly show: (record: T) => void,
  ) {
    focusAfterRemoval(this.state);
  }

  load(): void {
    this.current.set('loading');
    this.read()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (record) => {
          this.show(record);
          this.current.set('ready');
        },
        error: (error: ApiError) => {
          if (error.status === 404) openNotFound(this.router);
          else this.current.set('failed');
        },
      });
  }
}
