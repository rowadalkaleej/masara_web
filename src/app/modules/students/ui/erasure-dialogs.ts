import { DestroyRef, Injectable, Type, inject, signal } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Observable, tap } from 'rxjs';
import { ERASURE_STUDENT_ID } from './erasure-student';

/**
 * Opens the dialogs about an erasure. They belong to the page that provides this, and close with it. Back in the browser alone
 * does not close them: the page asks first when an answer is still to come, and that answer has to reach somebody.
 */
@Injectable()
export class ErasureDialogs {
  private readonly dialog = inject(MatDialog);
  private readonly opened = new Set<MatDialogRef<unknown>>();
  private readonly count = signal(0);
  /** Grows each time one closes: what stands in the lists can be new then, also after a refusal. */
  readonly closed = this.count.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.opened.forEach((ref) => ref.close()));
  }

  /** What the dialog closes with; undefined when it was cancelled. */
  open<R, D>(component: Type<unknown>, data: D): Observable<R | undefined> {
    const ref = this.dialog.open<unknown, D, R>(component, {
      width: '40rem',
      maxWidth: 'calc(100vw - 32px)',
      // A click outside must not lose what was typed.
      disableClose: true,
      closeOnNavigation: false,
      ariaDescribedBy: ERASURE_STUDENT_ID,
      data,
    });
    this.opened.add(ref);
    return ref.afterClosed().pipe(
      tap(() => {
        this.opened.delete(ref);
        this.count.update((n) => n + 1);
      }),
    );
  }
}
